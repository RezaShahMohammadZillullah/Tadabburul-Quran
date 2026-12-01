#!/usr/bin/env python3
"""
Tadabburul Quran - Bangla Audio Splitter & Aligner
===================================================
Extracts spoken Bangla translation segments from combined Arabic+Bangla Surah MP3s,
aligns every clip 1:1 with Quran verses (using Silence-Island Clustering + DP alignment),
cuts and concatenates Bangla-only MP3s (< 25 MB, 280 ms gap between verses),
and generates XXX_timestamps.json + demo-data.json + batch ZIPs.

Requirements:
  - Python 3.8+
  - ffmpeg & ffprobe in PATH
  - numpy (recommended for ~20x faster processing; pure-Python/C fallback included)
"""

import argparse
import array
import concurrent.futures
import ctypes
import json
import math
import os
import re
import shutil
import struct
import subprocess
import sys
import time
import urllib.request
import zipfile
import zlib
from pathlib import Path

try:
    import numpy as np
    HAS_NUMPY = True
except ImportError:
    HAS_NUMPY = False

ZIP_URL = "https://www.vartexengg.com/test/Projects/all-114.zip"
USER_AGENT = "Mozilla/5.0 (compatible; TadabburBnSplitter/1.0)"
MAX_MP3_BYTES = int(24.5 * 1024 * 1024)
GAP_MS = 280
SAMPLE_RATE_OUT = 24000
BASE_DIR = Path(__file__).resolve().parent
CACHE_DIR = BASE_DIR / "cache"
OUTPUT_DIR = BASE_DIR / "output"
BATCH_DIR = OUTPUT_DIR / "batches"

ALREADY_DONE_PRESET = set(range(1, 5)) | set(range(7, 21)) | {36, 56, 67}

SURAH_NAMES_BN = {
    1: "সূরা আল-ফাতিহা", 2: "সূরা আল-বাকারাহ", 3: "সূরা আলে ইমরান", 4: "সূরা আন-নিসা",
    5: "সূরা আল-মায়েদাহ", 6: "সূরা আল-আনআম", 7: "সূরা আল-আরাফ", 8: "সূরা আল-আনফাল",
    9: "সূরা আত-তাওবাহ", 10: "সূরা ইউনুস", 11: "সূরা হুদ", 12: "সূরা ইউসুফ",
    13: "সূরা আর-রাদ", 14: "সূরা ইবরাহীম", 15: "সূরা আল-হিজর", 16: "সূরা আন-নাহল",
    17: "সূরা বনী ইসরাঈল", 18: "সূরা আল-কাহফ", 19: "সূরা মারইয়াম", 20: "সূরা ত্বা-হা",
    21: "সূরা আল-আম্বিয়া", 22: "সূরা আল-হাজ্জ", 23: "সূরা আল-মুমিনূন", 24: "সূরা আন-নূর",
    25: "সূরা আল-ফুরকান", 26: "সূরা আশ-শুআরা", 27: "সূরা আন-নামল", 28: "সূরা আল-কাসাস",
    29: "সূরা আল-আনকাবূত", 30: "সূরা আর-রূম", 31: "সূরা লুকমান", 32: "সূরা আস-সাজদাহ",
    33: "সূরা আল-আহযাব", 34: "সূরা সাবা", 35: "সূরা ফাতির", 36: "সূরা ইয়াসিন",
    37: "সূরা আস-সাফফাত", 38: "সূরা সোয়াদ", 39: "সূরা আয-যুমার", 40: "সূরা গাফির",
    41: "সূরা ফুসসিলাত", 42: "সূরা আশ-শূরা", 43: "সূরা আয-যুখরুফ", 44: "সূরা আদ-দুখান",
    45: "সূরা আল-জাসিয়া", 46: "সূরা আল-আহকাফ", 47: "সূরা মুহাম্মাদ", 48: "সূরা আল-ফাতহ",
    49: "সূরা আল-হুজুরাত", 50: "সূরা ক্বাফ", 51: "সূরা আয-যারিয়াত", 52: "সূরা আত-তূর",
    53: "সূরা আন-নাজম", 54: "সূরা আল-কামার", 55: "সূরা আর-রাহমান", 56: "সূরা আল-ওয়াকিয়া",
    57: "সূরা আল-হাদীদ", 58: "সূরা আল-মুজাদিলাহ", 59: "সূরা আল-হাশর", 60: "সূরা আল-মুমতাহিনাহ",
    61: "সূরা আস-সাফ", 62: "সূরা আল-জুমুআহ", 63: "সূরা আল-মুনাফিকুন", 64: "সূরা আত-তাগাবুন",
    65: "সূরা আত-তালাক", 66: "সূরা আত-তাহরীম", 67: "সূরা আল-মুলক", 68: "সূরা আল-কালাম",
    69: "সূরা আল-হাক্কাহ", 70: "সূরা আল-মাআরিজ", 71: "সূরা নূহ", 72: "সূরা আল-জ্বিন",
    73: "সূরা আল-মুযযাম্মিল", 74: "সূরা আল-মুদ্দাসসির", 75: "সূরা আল-কিয়ামাহ", 76: "সূরা আদ-দাহর",
    77: "সূরা আল-মুরসালাত", 78: "সূরা আন-নাবা", 79: "সূরা আন-নাযিআত", 80: "সূরা আবাসা",
    81: "সূরা আত-তাকভীর", 82: "সূরা আল-ইনফিতার", 83: "সূরা আল-মুতাফফিফীন", 84: "সূরা আল-ইনশিকাক",
    85: "সূরা আল-বুরূজ", 86: "সূরা আত-তারিক", 87: "সূরা আল-আলা", 88: "সূরা আল-গাশিয়াহ",
    89: "সূরা আল-ফাজর", 90: "সূরা আল-বালাদ", 91: "সূরা আশ-শামস", 92: "সূরা আল-লাইল",
    93: "সূরা আদ-দুহা", 94: "সূরা আল-ইনশিরাহ", 95: "সূরা আত-তীন", 96: "সূরা আল-আলাক",
    97: "সূরা আল-কদর", 98: "সূরা আল-বাইয়্যিনাহ", 99: "সূরা আয-যিলযাল", 100: "সূরা আল-আদিয়াত",
    101: "সূরা আল-কারিআহ", 102: "সূরা আত-তাকাসুর", 103: "সূরা আল-আসর", 104: "সূরা আল-হুমাযাহ",
    105: "সূরা আল-ফীল", 106: "সূরা কুরাইশ", 107: "সূরা আল-মাউন", 108: "সূরা আল-কাওসার",
    109: "সূরা আল-কাফিরূন", 110: "সূরা আন-নাসর", 111: "সূরা আল-লাহাব", 112: "সূরা আল-ইখলাস",
    113: "সূরা আল-ফালাক", 114: "সূরা আন-নাস",
}


def http_get(url, headers=None, timeout=30, retries=3):
    hdrs = {"User-Agent": USER_AGENT}
    if headers:
        hdrs.update(headers)
    last_err = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=hdrs)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read(), resp.headers
        except Exception as e:
            last_err = e
            time.sleep(1.5 * (attempt + 1))
    raise last_err


def get_remote_zip_index():
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    idx_path = CACHE_DIR / "all114_cd.json"
    if idx_path.exists():
        raw = json.loads(idx_path.read_text("utf-8"))
        return {int(k): v for k, v in raw.items()}

    req = urllib.request.Request(ZIP_URL, method="HEAD", headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=25) as resp:
        total = int(resp.headers["Content-Length"])

    tail_start = max(0, total - 65536)
    tail, _ = http_get(ZIP_URL, headers={"Range": f"bytes={tail_start}-{total - 1}"}, timeout=30)
    eocd = tail.rfind(b"PK\x05\x06")
    if eocd < 0:
        raise RuntimeError("Could not locate ZIP End of Central Directory on remote server.")
    cd_size, cd_off = struct.unpack_from("<II", tail, eocd + 12)
    cd, _ = http_get(ZIP_URL, headers={"Range": f"bytes={cd_off}-{cd_off + cd_size - 1}"}, timeout=60)

    pos = 0
    entries = {}
    while pos < len(cd):
        if cd[pos:pos + 4] != b"PK\x01\x02":
            break
        meth, _, _, _, comp_sz, uncomp_sz, nlen, elen, clen, _, _, _, lhoff = struct.unpack_from(
            "<HHHIIIHHHHHII", cd, pos + 10
        )
        name = cd[pos + 46:pos + 46 + nlen].decode("utf-8", "replace")
        m = re.match(r"^(\d+)", name.split("/")[-1])
        if m:
            entries[int(m.group(1))] = {
                "name": name,
                "meth": meth,
                "comp": comp_sz,
                "uncomp": uncomp_sz,
                "lhoff": lhoff,
            }
        pos += 46 + nlen + elen + clen

    idx_path.write_text(json.dumps(entries, indent=2), "utf-8")
    return entries


def obtain_original_mp3(sid, input_source=None):
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    out_mp3 = CACHE_DIR / f"orig_{sid:03d}.mp3"

    if input_source:
        src = Path(input_source)
        if src.is_dir():
            for p in src.iterdir():
                if p.suffix.lower() == ".mp3":
                    m = re.match(r"^(\d+)", p.name)
                    if m and int(m.group(1)) == sid:
                        return p
        elif src.is_file() and src.suffix.lower() == ".zip":
            with zipfile.ZipFile(src, "r") as zf:
                for info in zf.infolist():
                    m = re.match(r"^(\d+)", Path(info.filename).name)
                    if m and int(m.group(1)) == sid:
                        if out_mp3.exists() and out_mp3.stat().st_size == info.file_size:
                            return out_mp3
                        part_mp3 = out_mp3.with_name(f"orig_{sid:03d}.part.mp3")
                        with zf.open(info) as fin, open(part_mp3, "wb") as fout:
                            shutil.copyfileobj(fin, fout)
                        part_mp3.replace(out_mp3)
                        return out_mp3

    cd = get_remote_zip_index()
    if sid not in cd:
        raise RuntimeError(f"Surah {sid:03d} not found in remote all-114.zip index")
    entry = cd[sid]
    if out_mp3.exists() and out_mp3.stat().st_size == entry["uncomp"]:
        return out_mp3

    lhoff = entry["lhoff"]
    lh, _ = http_get(ZIP_URL, headers={"Range": f"bytes={lhoff}-{lhoff + 29}"}, timeout=25)
    if lh[:4] != b"PK\x03\x04":
        raise RuntimeError(f"Invalid ZIP local header for Surah {sid:03d}")
    nlen, elen = struct.unpack_from("<HH", lh, 26)
    data_start = lhoff + 30 + nlen + elen
    comp_sz = entry["comp"]

    # Download in 4MB chunks for reliability on slower links
    chunk_sz = 4 * 1024 * 1024
    buf = bytearray()
    offset = 0
    while offset < comp_sz:
        end = min(comp_sz - 1, offset + chunk_sz - 1)
        part, _ = http_get(
            ZIP_URL,
            headers={"Range": f"bytes={data_start + offset}-{data_start + end}"},
            timeout=120,
            retries=4,
        )
        buf.extend(part)
        offset = end + 1

    raw = bytes(buf)
    if entry["meth"] == 8:
        raw = zlib.decompress(raw, -zlib.MAX_WBITS)
    elif entry["meth"] != 0:
        raise RuntimeError(f"Unsupported ZIP compression method {entry['meth']}")

    tmp_mp3 = out_mp3.with_suffix(".mp3.part")
    tmp_mp3.write_bytes(raw)
    tmp_mp3.replace(out_mp3)
    return out_mp3


def get_banglaquran_slug(sid):
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    slug_cache = CACHE_DIR / "bq_slugs.json"
    if slug_cache.exists():
        slugs = json.loads(slug_cache.read_text("utf-8"))
    else:
        raw_bytes, _ = http_get("https://banglaquran.app/", timeout=25)
        raw = raw_bytes.decode("utf-8", "replace")
        pairs = re.findall(r"/sura/(\d+)/([a-z0-9-]+)", raw)
        slugs = {str(int(k)): v for k, v in pairs}
        slug_cache.write_text(json.dumps(slugs, indent=2), "utf-8")
    return slugs[str(sid)]


def fetch_surah_texts_cached(sid):
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache = CACHE_DIR / f"texts_{sid:03d}.json"
    if cache.exists():
        d = json.loads(cache.read_text("utf-8"))
        return d["chapter"], d["verses"]

    ch_bytes, _ = http_get(f"https://api.quran.com/api/v4/chapters/{sid}?language=bn", timeout=25)
    ch_info = json.loads(ch_bytes.decode("utf-8"))["chapter"]
    bismillah_pre = bool(ch_info.get("bismillah_pre", True))
    verses_count = int(ch_info["verses_count"])

    ar_map, tai_map = {}, {}
    page = 1
    while True:
        v_url = (
            f"https://api.quran.com/api/v4/verses/by_chapter/{sid}"
            f"?language=bn&translations=161&fields=text_uthmani&per_page=100&page={page}"
        )
        vd_bytes, _ = http_get(v_url, timeout=25)
        vd = json.loads(vd_bytes.decode("utf-8"))
        for v in vd["verses"]:
            vn = int(v["verse_number"])
            ar_map[vn] = (v.get("text_uthmani") or "").strip()
            tr = (v.get("translations") or [{}])[0].get("text", "")
            tai_map[vn] = re.sub(r"<[^>]+>", "", tr).strip()
        if not vd.get("pagination", {}).get("next_page"):
            break
        page += 1

    slug = get_banglaquran_slug(sid)
    bq_bytes, _ = http_get(f"https://banglaquran.app/sura/{sid}/{slug}/bangla", timeout=30)
    bq_raw = bq_bytes.decode("utf-8", "replace").replace('\\"', '"')
    matches = re.findall(r'"bangla"\s*:\s*"([^"]+)"', bq_raw)

    bn_digs = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")
    spoken_by_vn = {}
    bismillah_bn = None
    for m in matches:
        txt = m.replace("\\n", " ").replace("\\u200c", "\u200c").strip()
        pm = re.match(r"^[০-৯0-9]+\s*[-–:]\s*([০-৯0-9]+)\s*[:：]\s*(.+)$", txt)
        if pm:
            vn = int(pm.group(1).translate(bn_digs))
            spoken_by_vn[vn] = pm.group(2).strip()
        elif "দয়াময়" in txt and "নামে" in txt and bismillah_bn is None:
            bismillah_bn = txt

    out = []
    if bismillah_pre and sid != 1:
        out.append({
            "verseNumber": 0,
            "verseKey": f"{sid}:0",
            "arabic": "بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ",
            "bnSpoken": bismillah_bn or "দয়াময় পরম দয়ালু আল্লাহর নামে",
            "bnTaisir": "দয়াময়, পরম দয়ালু আল্লাহর নামে।",
        })
    for vn in range(1, verses_count + 1):
        out.append({
            "verseNumber": vn,
            "verseKey": f"{sid}:{vn}",
            "arabic": ar_map.get(vn, ""),
            "bnSpoken": spoken_by_vn.get(vn) or tai_map.get(vn, ""),
            "bnTaisir": tai_map.get(vn, ""),
        })

    cache.write_text(json.dumps({"chapter": ch_info, "verses": out}, ensure_ascii=False), "utf-8")
    return ch_info, out


_C_LIB = None


def _try_get_c_lib():
    global _C_LIB
    if _C_LIB is not None:
        return _C_LIB if _C_LIB else None
    gcc = shutil.which("gcc")
    if not gcc:
        _C_LIB = False
        return None
    c_path = CACHE_DIR / "bn_feat.c"
    so_path = CACHE_DIR / "bn_feat.so"
    if not so_path.exists():
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        c_code = r"""
#include <math.h>
#include <stdint.h>
void extract_features(const int16_t *pcm, int ns, int hop, float *out_db, float *out_zcr, float *out_flux) {
    int nf = ns / hop;
    for (int f = 0; f < nf; f++) {
        const int16_t *p = pcm + f * hop;
        double sq = 0.0, ab = 0.0, df = 0.0;
        int zc = 0;
        for (int i = 0; i < hop; i++) {
            double v = p[i] / 32768.0;
            sq += v * v;
            ab += fabs(v);
            if (i > 0) {
                double prev = p[i - 1] / 32768.0;
                if ((v >= 0 && prev < 0) || (v < 0 && prev >= 0)) zc++;
                df += fabs(v - prev);
            }
        }
        double rms = sqrt(sq / hop);
        out_db[f] = (float)(20.0 * log10(rms + 1e-9));
        out_zcr[f] = (float)((double)zc / (hop - 1));
        out_flux[f] = (float)(df / (ab + 1e-6));
    }
}
"""
        c_path.write_text(c_code, "utf-8")
        res = subprocess.run([gcc, "-O3", "-shared", "-fPIC", str(c_path), "-o", str(so_path), "-lm"],
                             capture_output=True)
        if res.returncode != 0:
            _C_LIB = False
            return None
    lib = ctypes.CDLL(str(so_path))
    lib.extract_features.argtypes = [
        ctypes.c_void_p, ctypes.c_int, ctypes.c_int,
        ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p
    ]
    _C_LIB = lib
    return lib


def extract_100ms_features(mp3_path):
    pcm = subprocess.check_output(
        ["ffmpeg", "-v", "fatal", "-vn", "-i", str(mp3_path), "-ac", "1", "-ar", "16000", "-f", "s16le", "-"]
    )
    hop = 320  # 20 ms at 16 kHz
    ns = len(pcm) // 2
    nf = ns // hop
    n100 = nf // 5
    if n100 == 0:
        return []

    if HAS_NUMPY:
        samples = np.frombuffer(pcm[:nf * hop * 2], dtype=np.int16).astype(np.float32) / 32768.0
        frames = samples.reshape(nf, hop)
        rms = np.sqrt(np.mean(frames * frames, axis=1))
        db = 20.0 * np.log10(rms + 1e-9)
        pos = frames >= 0.0
        zc = np.sum(pos[:, 1:] != pos[:, :-1], axis=1) / float(hop - 1)
        ab = np.sum(np.abs(frames), axis=1)
        df = np.sum(np.abs(np.diff(frames, axis=1)), axis=1)
        fl = df / (ab + 1e-6)

        db100 = db[:n100 * 5].reshape(n100, 5).mean(axis=1)
        zc100 = zc[:n100 * 5].reshape(n100, 5).mean(axis=1)
        fl100 = fl[:n100 * 5].reshape(n100, 5).mean(axis=1)
        return list(zip(db100.tolist(), zc100.tolist(), fl100.tolist()))

    c_lib = _try_get_c_lib()
    if c_lib is not None:
        arr = (ctypes.c_int16 * ns).from_buffer_copy(pcm)
        db = (ctypes.c_float * nf)()
        zc = (ctypes.c_float * nf)()
        fl = (ctypes.c_float * nf)()
        c_lib.extract_features(arr, ns, hop, db, zc, fl)
        return [
            (sum(db[i * 5:(i + 1) * 5]) / 5.0,
             sum(zc[i * 5:(i + 1) * 5]) / 5.0,
             sum(fl[i * 5:(i + 1) * 5]) / 5.0)
            for i in range(n100)
        ]

    # Pure-Python fallback
    arr = array.array("h")
    arr.frombytes(pcm[:nf * hop * 2])
    db_l, zc_l, fl_l = [], [], []
    inv32 = 1.0 / 32768.0
    for f in range(nf):
        base = f * hop
        sq = 0.0
        ab = 0.0
        df = 0.0
        z = 0
        prev = arr[base] * inv32
        sq += prev * prev
        ab += abs(prev)
        for i in range(1, hop):
            v = arr[base + i] * inv32
            sq += v * v
            ab += abs(v)
            if (v >= 0.0) != (prev >= 0.0):
                z += 1
            df += abs(v - prev)
            prev = v
        db_l.append(20.0 * math.log10(math.sqrt(sq / hop) + 1e-9))
        zc_l.append(z / float(hop - 1))
        fl_l.append(df / (ab + 1e-6))
    return [
        (sum(db_l[i * 5:(i + 1) * 5]) / 5.0,
         sum(zc_l[i * 5:(i + 1) * 5]) / 5.0,
         sum(fl_l[i * 5:(i + 1) * 5]) / 5.0)
        for i in range(n100)
    ]


def probe_duration_sec(mp3_path):
    try:
        out = subprocess.check_output(
            [
                "ffprobe", "-v", "error",
                "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1",
                str(mp3_path),
            ],
            stderr=subprocess.DEVNULL,
        ).decode("utf-8", "replace").strip()
        return float(out) if out else 0.0
    except Exception:
        return 0.0


def extract_islands(feats, thresh=-31.5):
    n = len(feats)
    islands = []
    i = 0
    while i < n:
        if feats[i][0] >= thresh:
            j = i
            while j < n and feats[j][0] >= thresh:
                j += 1
            if j - i >= 4:
                islands.append((i, j))
            i = j
        else:
            i += 1
    return islands


def _gauss_dist(p, m, sd, w_db, cap=9.0):
    z0 = min(cap, ((p[0] - m[0]) / sd[0]) ** 2)
    z1 = min(cap, ((p[1] - m[1]) / sd[1]) ** 2)
    z2 = min(cap, ((p[2] - m[2]) / sd[2]) ** 2)
    return w_db * z0 + z1 + 1.2 * z2 + math.log(sd[1] * sd[2]) + 0.5 * w_db * math.log(sd[0])


def _fit_island_gmm(isl_subset):
    pts = []
    for d_m, z_m, f_m, a, b in isl_subset:
        dur = b - a
        if dur < 5:
            continue
        rep = min(4, max(1, dur // 12))
        pts.extend([(d_m, z_m, f_m)] * rep)
    if len(pts) < 6:
        pts = [x[:3] for x in isl_subset]

    m = [sum(p[j] for p in pts) / len(pts) for j in range(3)]
    sd = [max(1e-4, math.sqrt(sum((p[j] - m[j]) ** 2 for p in pts) / len(pts))) for j in range(3)]

    ds_s = sorted(p[0] for p in pts)
    fl_s = sorted(p[2] for p in pts)
    db_spread = ds_s[int(0.85 * len(ds_s))] - ds_s[int(0.15 * len(ds_s))]
    fl_spread = fl_s[int(0.85 * len(fl_s))] - fl_s[int(0.15 * len(fl_s))]
    cov_db_negfl = sum(((p[0] - m[0]) / sd[0]) * (-(p[2] - m[2]) / sd[2]) for p in pts) / len(pts)

    if cov_db_negfl >= 0.35 and fl_spread >= 0.25:
        w_db = max(0.8, min(1.8, cov_db_negfl * 1.8))
    else:
        w_db = max(0.6, min(2.2, db_spread / 4.8))

    scored = sorted(
        pts,
        key=lambda p: w_db * ((p[0] - m[0]) / sd[0]) - ((p[1] - m[1]) / sd[1]) - 1.2 * ((p[2] - m[2]) / sd[2]),
    )
    ar_pts = scored[:len(scored) // 2]
    bn_pts = scored[len(scored) // 2:]

    for _ in range(12):
        ma = [sum(p[j] for p in ar_pts) / len(ar_pts) for j in range(3)]
        mb = [sum(p[j] for p in bn_pts) / len(bn_pts) for j in range(3)]
        sa = [
            max(2.0, math.sqrt(sum((p[0] - ma[0]) ** 2 for p in ar_pts) / len(ar_pts))),
            max(0.025, math.sqrt(sum((p[1] - ma[1]) ** 2 for p in ar_pts) / len(ar_pts))),
            max(0.070, math.sqrt(sum((p[2] - ma[2]) ** 2 for p in ar_pts) / len(ar_pts))),
        ]
        sb = [
            max(2.0, math.sqrt(sum((p[0] - mb[0]) ** 2 for p in bn_pts) / len(bn_pts))),
            max(0.025, math.sqrt(sum((p[1] - mb[1]) ** 2 for p in bn_pts) / len(bn_pts))),
            max(0.070, math.sqrt(sum((p[2] - mb[2]) ** 2 for p in bn_pts) / len(bn_pts))),
        ]
        na, nb = [], []
        for p in pts:
            da = _gauss_dist(p, ma, sa, w_db)
            db = _gauss_dist(p, mb, sb, w_db)
            (nb if db <= da else na).append(p)
        if len(na) >= max(2, len(pts) // 10) and len(nb) >= max(2, len(pts) // 10):
            ar_pts, bn_pts = na, nb
        else:
            break

    score_a = w_db * (ma[0] / sd[0]) - (ma[1] / sd[1]) - (ma[2] / sd[2])
    score_b = w_db * (mb[0] / sd[0]) - (mb[1] / sd[1]) - (mb[2] / sd[2])
    if score_a > score_b:
        ma, mb, sa, sb = mb, ma, sb, sa
    return ma, mb, sa, sb, w_db


def segment_bn_islands(feats, intro_frames=24):
    islands = extract_islands(feats, -31.5)
    if len(islands) < 6 and feats:
        ds_all = sorted(x[0] for x in feats)
        dyn_t = max(-31.5, min(-24.0, ds_all[int(0.15 * len(ds_all))] + 3.0))
        islands2 = extract_islands(feats, dyn_t)
        if len(islands2) > len(islands):
            islands = islands2
    if len(islands) < 4:
        raise RuntimeError("Audio appears silent or has too few speech islands.")

    # Compute per-island median (dB, ZCR, Flux) to avoid chopping word endings across edit cuts
    isl_feats = []
    for a, b in islands:
        ds = sorted(feats[k][0] for k in range(a, b))
        zs = sorted(feats[k][1] for k in range(a, b))
        fs = sorted(feats[k][2] for k in range(a, b))
        isl_feats.append((ds[len(ds) // 2], zs[len(zs) // 2], fs[len(fs) // 2], a, b))

    M = len(isl_feats)
    ma_g, mb_g, sa_g, sb_g, w_g = _fit_island_gmm(isl_feats)
    models = []
    if M >= 130:
        win, step = 90, 30
        for st in range(0, M, step):
            en = min(M, st + win)
            if en - st < 60:
                st = max(0, M - win)
                en = M
            models.append((st, en, *_fit_island_gmm(isl_feats[st:en])))
            if en == M:
                break
    else:
        models.append((0, M, ma_g, mb_g, sa_g, sb_g, w_g))

    is_ar_frame = [0] * len(feats)
    labels = []
    for idx, (d_m, z_m, f_m, a, b) in enumerate(isl_feats):
        if b <= intro_frames or (a < intro_frames and (b - intro_frames) < 5):
            labels.append(0)
            for k in range(a, b):
                is_ar_frame[k] = 1
            continue
        p = (d_m, z_m, f_m)
        votes = []
        for st, en, ma, mb, sa, sb, w_db in models:
            if st <= idx < en:
                da = _gauss_dist(p, ma, sa, w_db)
                db = _gauss_dist(p, mb, sb, w_db)
                votes.append(da - db)
        vote_sign = sum(1 if v > 0 else -1 for v in votes)
        lab = 1 if (vote_sign > 0 or (vote_sign == 0 and sum(votes) > 0)) else 0
        labels.append(lab)
        if lab == 0:
            for k in range(a, b):
                is_ar_frame[k] = 1

    # Merge consecutive Bangla islands separated by <= 600ms silence; keep sub-islands for un-merging if K < N
    groups = []
    prev_was_bn = False
    for lab, (_, _, _, a, b) in zip(labels, isl_feats):
        if lab == 1:
            if prev_was_bn and groups and (a * 100 - groups[-1][-1][1]) <= 600:
                groups[-1].append((a * 100, b * 100))
            else:
                groups.append([(a * 100, b * 100)])
            prev_was_bn = True
        else:
            prev_was_bn = False

    groups = [g for g in groups if (g[-1][1] - g[0][0]) >= 500]
    return groups, is_ar_frame, ma_g, mb_g


def align_bn_segments(groups, is_ar_frame, verses, feats, ma, mb):
    N = len(verses)

    # If fewer groups than verses, un-merge longest multi-island groups at their largest internal silence pause first
    cur_groups = [list(g) for g in groups]
    while len(cur_groups) < N:
        split_candidates = [(idx, g[-1][1] - g[0][0]) for idx, g in enumerate(cur_groups) if len(g) >= 2]
        if not split_candidates:
            break
        best_idx = max(split_candidates, key=lambda x: x[1])[0]
        g = cur_groups[best_idx]
        gap_i = max(range(len(g) - 1), key=lambda k: g[k + 1][0] - g[k][1])
        cur_groups[best_idx:best_idx + 1] = [g[:gap_i + 1], g[gap_i + 1:]]

    segs = [(g[0][0], g[-1][1]) for g in cur_groups]
    K = len(segs)
    if K == N:
        return list(segs)

    chars = [max(8, len(v["bnSpoken"])) for v in verses]
    if K > N:
        cand_durs = [e - s for s, e in segs if e - s >= 1000]
        if not cand_durs:
            cand_durs = [e - s for s, e in segs]
        rate = sum(chars) / max(1.0, sum(cand_durs) / 1000.0)
        exp_ms = [1000.0 * c / rate for c in chars]

        INF = 1e18
        dp = [[INF] * (K + 1) for _ in range(N + 1)]
        bp = [[(0, 0)] * (K + 1) for _ in range(N + 1)]
        dp[0][0] = 0.0
        mid_db = 0.5 * (mb[0] + ma[0])
        mid_fl = 0.5 * (mb[2] + ma[2])

        gap_pref = [0.0] * K
        for g in range(K - 1):
            ga, gb = segs[g][1] // 100, segs[g + 1][0] // 100
            ar_cnt = sum(is_ar_frame[ga:gb])
            pen = (45.0 + ar_cnt * 3.0) if ar_cnt >= 16 else (ar_cnt * 0.4)
            gap_pref[g + 1] = gap_pref[g] + pen

        skip_cost = []
        for a, b in segs:
            dur_s = (b - a) / 1000.0
            f0, f1 = a // 100, b // 100
            act = [feats[k] for k in range(f0, f1) if feats[k][0] > -30.0]
            if not act:
                skip_cost.append(1.0)
                continue
            avg_db = sum(x[0] for x in act) / len(act)
            avg_fl = sum(x[2] for x in act) / len(act)
            db_ok = avg_db >= mid_db - 1.0
            fl_ok = avg_fl <= mid_fl + 0.03
            if dur_s >= 1.4 and db_ok and fl_ok:
                sc = 300.0 + dur_s * 20.0
            elif dur_s >= 1.1 and db_ok:
                sc = 45.0 + dur_s * 10.0
            else:
                sc = (dur_s ** 1.3) * 3.5
            skip_cost.append(sc)

        for j in range(1, K + 1):
            dp[0][j] = dp[0][j - 1] + skip_cost[j - 1]
            bp[0][j] = (j - 1, 0)

        for i in range(1, N + 1):
            denom = max(exp_ms[i - 1], 500.0)
            prev_row = dp[i - 1]
            cur_row = dp[i]
            cur_bp = bp[i]
            for j in range(i, K + 1):
                best = cur_row[j - 1] + skip_cost[j - 1]
                best_bp = (j - 1, 0)
                s_end = segs[j - 1][1]
                gp_j = gap_pref[j - 1]
                max_m = min(12, j - i + 1)
                for m in range(1, max_m + 1):
                    pj = j - m
                    pc = prev_row[pj]
                    if pc >= INF:
                        continue
                    dur_ms = s_end - segs[pj][0]
                    ar_pen = gp_j - gap_pref[pj]
                    ratio = (dur_ms if dur_ms > 500 else 500.0) / denom
                    cost = pc + (math.log(ratio) ** 2) * 10.0 + (m - 1) * 1.8 + ar_pen
                    if cost < best:
                        best = cost
                        best_bp = (pj, 1)
                cur_row[j] = best
                cur_bp[j] = best_bp

        res = [None] * N
        ci, cj = N, K
        while ci > 0 or cj > 0:
            pj, used = bp[ci][cj]
            if used == 0:
                cj = pj
            else:
                res[ci - 1] = (segs[pj][0], segs[cj - 1][1])
                ci -= 1
                cj = pj
        return res

    # Fallback when fewer segments than verses remain: split longest segment at lowest-energy dip
    cur = [list(x) for x in segs]
    while len(cur) < N:
        best_idx = max(range(len(cur)), key=lambda idx: cur[idx][1] - cur[idx][0])
        s_ms, e_ms = cur[best_idx]
        a = max(0, s_ms // 100 + 5)
        b = min(len(feats) - 1, e_ms // 100 - 5)
        if b <= a:
            mid = ((s_ms + e_ms) // 200) * 100
        else:
            mid = min(range(a, b + 1), key=lambda f: feats[f][0]) * 100
        cur[best_idx:best_idx + 1] = [[s_ms, mid], [mid + 100, e_ms]]
    return [tuple(x) for x in cur]


def render_bn_mp3_and_timestamps(orig_mp3, sid, verses, aligned_ms, out_mp3, out_ts):
    # Decode once to 24kHz mono s16le raw PCM for millisecond-exact slicing (zero CLI length limit)
    tmp_pcm = CACHE_DIR / f"tmp_24k_{sid:03d}.pcm"
    comb_pcm = CACHE_DIR / f"comb_24k_{sid:03d}.pcm"
    subprocess.run(
        ["ffmpeg", "-v", "fatal", "-vn", "-y", "-i", str(orig_mp3), "-ac", "1", "-ar", str(SAMPLE_RATE_OUT), "-f", "s16le", str(tmp_pcm)],
        check=True,
    )

    try:
        raw_bytes = tmp_pcm.read_bytes()
        total_samples = len(raw_bytes) // 2
        gap_samples = int(GAP_MS * SAMPLE_RATE_OUT / 1000)
        fade_samples = int(0.005 * SAMPLE_RATE_OUT)  # 5ms anti-click fade

        timestamps = []
        bn_cursor_ms = 0

        if HAS_NUMPY:
            src = np.frombuffer(raw_bytes, dtype=np.int16)
            silence = np.zeros(gap_samples, dtype=np.int16)
            ramp_in = np.linspace(0.0, 1.0, fade_samples, dtype=np.float32)
            ramp_out = np.linspace(1.0, 0.0, fade_samples, dtype=np.float32)
            chunks = []
            for idx, (v, (s_ms, e_ms)) in enumerate(zip(verses, aligned_ms)):
                s_idx = max(0, min(total_samples - 1, int(s_ms * SAMPLE_RATE_OUT / 1000)))
                e_idx = max(s_idx + 240, min(total_samples, int(e_ms * SAMPLE_RATE_OUT / 1000)))
                clip = src[s_idx:e_idx].copy()
                if len(clip) > 2 * fade_samples:
                    clip[:fade_samples] = (clip[:fade_samples].astype(np.float32) * ramp_in).astype(np.int16)
                    clip[-fade_samples:] = (clip[-fade_samples:].astype(np.float32) * ramp_out).astype(np.int16)
                dur_ms = int(round((e_idx - s_idx) * 1000.0 / SAMPLE_RATE_OUT))
                bn_start = bn_cursor_ms
                bn_end = bn_start + dur_ms
                timestamps.append({
                    "verseNumber": v["verseNumber"],
                    "verseKey": v["verseKey"],
                    "origStartMs": int(s_ms),
                    "origEndMs": int(e_ms),
                    "bnStartMs": bn_start,
                    "bnEndMs": bn_end,
                })
                chunks.append(clip)
                if idx < len(verses) - 1:
                    chunks.append(silence)
                    bn_cursor_ms = bn_end + GAP_MS
            comb_pcm.write_bytes(np.concatenate(chunks).tobytes())
        else:
            silence_bytes = b"\x00" * (gap_samples * 2)
            with open(comb_pcm, "wb") as fout:
                for idx, (v, (s_ms, e_ms)) in enumerate(zip(verses, aligned_ms)):
                    s_idx = max(0, min(total_samples - 1, int(s_ms * SAMPLE_RATE_OUT / 1000)))
                    e_idx = max(s_idx + 240, min(total_samples, int(e_ms * SAMPLE_RATE_OUT / 1000)))
                    clip = array.array("h")
                    clip.frombytes(raw_bytes[s_idx * 2:e_idx * 2])
                    n_c = len(clip)
                    if n_c > 2 * fade_samples:
                        for k in range(fade_samples):
                            w = k / float(fade_samples)
                            clip[k] = int(clip[k] * w)
                            clip[n_c - 1 - k] = int(clip[n_c - 1 - k] * w)
                    dur_ms = int(round((e_idx - s_idx) * 1000.0 / SAMPLE_RATE_OUT))
                    bn_start = bn_cursor_ms
                    bn_end = bn_start + dur_ms
                    timestamps.append({
                        "verseNumber": v["verseNumber"],
                        "verseKey": v["verseKey"],
                        "origStartMs": int(s_ms),
                        "origEndMs": int(e_ms),
                        "bnStartMs": bn_start,
                        "bnEndMs": bn_end,
                    })
                    fout.write(clip.tobytes())
                    if idx < len(verses) - 1:
                        fout.write(silence_bytes)
                        bn_cursor_ms = bn_end + GAP_MS

        # Encode MP3 staying strictly < 24.5 MB
        tmp_out = out_mp3.with_name(out_mp3.stem + ".part.mp3")
        chosen_br = "64k"
        for br in ["64k", "56k", "48k", "40k", "32k"]:
            chosen_br = br
            subprocess.run(
                [
                    "ffmpeg", "-v", "fatal", "-y",
                    "-f", "s16le", "-ar", str(SAMPLE_RATE_OUT), "-ac", "1", "-i", str(comb_pcm),
                    "-c:a", "libmp3lame", "-b:a", br, "-f", "mp3", str(tmp_out),
                ],
                check=True,
            )
            if tmp_out.stat().st_size <= MAX_MP3_BYTES:
                break
        tmp_out.replace(out_mp3)

        tmp_ts = out_ts.with_suffix(".json.part")
        tmp_ts.write_text(json.dumps(timestamps, indent=2), "utf-8")
        tmp_ts.replace(out_ts)
        return chosen_br, out_mp3.stat().st_size, timestamps
    finally:
        for p in (tmp_pcm, comb_pcm):
            if p.exists():
                p.unlink()


def is_surah_done(sid, out_dir=None):
    target_dir = Path(out_dir) if out_dir else OUTPUT_DIR
    mp3 = target_dir / f"{sid:03d}_bn.mp3"
    ts = target_dir / f"{sid:03d}_timestamps.json"
    if not mp3.exists() or not ts.exists() or mp3.stat().st_size < 30000:
        return False
    try:
        data = json.loads(ts.read_text("utf-8"))
        return isinstance(data, list) and len(data) >= 3
    except Exception:
        return False


def process_one_surah(args):
    sid, input_source, force, keep_orig, out_dir_str = args
    target_dir = Path(out_dir_str)
    target_dir.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    out_mp3 = target_dir / f"{sid:03d}_bn.mp3"
    out_ts = target_dir / f"{sid:03d}_timestamps.json"

    if not force and is_surah_done(sid, target_dir):
        return (sid, "SKIPPED", 0, 0, [])

    ch, verses = fetch_surah_texts_cached(sid)
    orig_mp3 = obtain_original_mp3(sid, input_source)
    cleanup_orig = (not keep_orig) and (orig_mp3.parent == CACHE_DIR)

    try:
        feats = extract_100ms_features(orig_mp3)
        decoded_sec = len(feats) * 0.1
        probed_sec = probe_duration_sec(orig_mp3)
        trunc_warn = ""
        if probed_sec > 30.0 and decoded_sec < 0.75 * probed_sec:
            trunc_warn = f" | WARN: source truncated ({decoded_sec/60:.1f}m decoded vs {probed_sec/60:.1f}m header)"

        intro_frames = 65 if sid == 9 else 24
        groups, is_ar_frame, ma, mb = segment_bn_islands(feats, intro_frames=intro_frames)
        aligned = align_bn_segments(groups, is_ar_frame, verses, feats, ma, mb)
        br, sz_bytes, _ = render_bn_mp3_and_timestamps(orig_mp3, sid, verses, aligned, out_mp3, out_ts)

        chars = [max(8, len(v["bnSpoken"])) for v in verses]
        rate = sum(chars) / max(1.0, sum(e - s for s, e in aligned) / 1000.0)
        outliers = [
            (verses[k]["verseNumber"], round((b - a) / 1000.0, 1), round(chars[k] / rate, 1))
            for k, (a, b) in enumerate(aligned)
            if (b - a) / 1000.0 > 2.2 * (chars[k] / rate) and (b - a) > 25000
        ]
        elapsed = time.time() - t0
        return (sid, f"OK ({br}, {sz_bytes / (1024*1024):.1f}MB, N={len(verses)}, G={len(groups)}, {elapsed:.1f}s){trunc_warn}", sz_bytes, elapsed, outliers)
    finally:
        if cleanup_orig and orig_mp3.exists():
            orig_mp3.unlink()


def build_demo_data_json():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    existing_dir = BASE_DIR / "existing_timestamps"
    demo = {}
    for sid in range(1, 115):
        mp3 = OUTPUT_DIR / f"{sid:03d}_bn.mp3"
        ts = OUTPUT_DIR / f"{sid:03d}_timestamps.json"
        if mp3.exists() and ts.exists():
            ts_path = ts
        elif (existing_dir / f"{sid:03d}_timestamps.json").exists():
            ts_path = existing_dir / f"{sid:03d}_timestamps.json"
        else:
            continue
        ch, verses = fetch_surah_texts_cached(sid)
        ts_list = json.loads(ts_path.read_text("utf-8"))
        if len(ts_list) != len(verses):
            print(f"[WARN] Surah {sid:03d}: ts count {len(ts_list)} != verse count {len(verses)}")
            continue
        merged_verses = []
        for v, t in zip(verses, ts_list):
            merged_verses.append({
                "verseNumber": v["verseNumber"],
                "verseKey": v["verseKey"],
                "arabic": v["arabic"],
                "bnSpoken": v["bnSpoken"],
                "bnTaisir": v["bnTaisir"],
                "bnStartMs": t["bnStartMs"],
                "bnEndMs": t["bnEndMs"],
            })
        demo[str(sid)] = {
            "id": sid,
            "nameBn": SURAH_NAMES_BN.get(sid, f"সূরা {ch.get('translated_name', {}).get('name', sid)}"),
            "nameAr": f"سورة {ch.get('name_arabic', '')}".strip(),
            "versesCount": int(ch["verses_count"]),
            "bnAudio": f"/demo-bn/{sid:03d}_bn.mp3",
            "verses": merged_verses,
        }
    out_path = OUTPUT_DIR / "demo-data.json"
    out_path.write_text(json.dumps(demo, ensure_ascii=False), "utf-8")
    print(f"Built {out_path} with {len(demo)} Surahs ({out_path.stat().st_size / 1024:.0f} KB).")


def make_batch_zips():
    BATCH_DIR.mkdir(parents=True, exist_ok=True)
    batches = [
        ("bn-batch-1-20.zip", range(1, 21)),
        ("bn-batch-21-40.zip", range(21, 41)),
        ("bn-batch-41-70.zip", range(41, 71)),
        ("bn-batch-71-114.zip", range(71, 115)),
    ]
    for zname, sids in batches:
        files = [OUTPUT_DIR / f"{s:03d}_bn.mp3" for s in sids if (OUTPUT_DIR / f"{s:03d}_bn.mp3").exists()]
        if not files:
            continue
        zpath = BATCH_DIR / zname
        with zipfile.ZipFile(zpath, "w", compression=zipfile.ZIP_STORED) as zf:
            for f in files:
                zf.write(f, arcname=f.name)
            for s in sids:
                tf = OUTPUT_DIR / f"{s:03d}_timestamps.json"
                if tf.exists():
                    zf.write(tf, arcname=tf.name)
        print(f"Packaged {zpath.name}: {len(files)} MP3s ({zpath.stat().st_size / (1024*1024):.1f} MB)")


def parse_surah_list(spec, preset):
    if spec:
        out = set()
        for part in spec.split(","):
            part = part.strip()
            if "-" in part:
                a, b = part.split("-", 1)
                out.update(range(int(a), int(b) + 1))
            elif part:
                out.add(int(part))
        return sorted(s for s in out if 1 <= s <= 114)
    if preset == "missing":
        return sorted(s for s in range(1, 115) if s not in ALREADY_DONE_PRESET)
    if preset == "all":
        return list(range(1, 115))
    return []


def check_dependencies():
    for bin_name in ("ffmpeg", "ffprobe"):
        if not shutil.which(bin_name):
            print(f"[ERROR] '{bin_name}' not found in PATH. Please install FFmpeg first.")
            sys.exit(1)
    mode = "NumPy (fast)" if HAS_NUMPY else ("GCC C helper" if shutil.which("gcc") else "Pure Python (slower)")
    print(f"Environment OK | ffmpeg: found | Feature engine: {mode}")


def resolve_input_source(cli_input, stream_only):
    if cli_input:
        cleaned = cli_input.strip().strip('"').strip("'")
        if not Path(cleaned).exists():
            print(f"[ERROR] Input path not found: {cleaned}")
            sys.exit(1)
        return cleaned
    if stream_only:
        return None

    # Auto-detect all-114.zip or input folder in common locations
    candidates = [
        BASE_DIR / "all-114.zip",
        BASE_DIR.parent / "all-114.zip",
        BASE_DIR / "input",
        Path.home() / "Downloads" / "all-114.zip",
        Path.home() / "Desktop" / "all-114.zip",
    ]
    for cand in candidates:
        if cand.is_file() or (cand.is_dir() and any(cand.glob("*.mp3"))):
            print(f"Found local audio source: {cand}")
            return str(cand)

    if sys.stdin.isatty():
        print("\n[INPUT] Select your local 'all-114.zip' file (or Cancel to stream online)...")
        picked = None
        try:
            import tkinter as tk
            from tkinter import filedialog
            root = tk.Tk()
            root.withdraw()
            root.attributes("-topmost", True)
            picked = filedialog.askopenfilename(
                title="Select all-114.zip (or Cancel to stream online)",
                filetypes=[("ZIP archives", "*.zip"), ("All files", "*.*")],
            )
            root.destroy()
        except Exception:
            picked = None

        if picked and Path(picked).exists():
            print(f"Selected local file: {picked}")
            return picked

        try:
            typed = input("Paste path to all-114.zip / MP3 folder (or press Enter to stream online): ").strip()
            typed = typed.strip('"').strip("'")
            if typed:
                if Path(typed).exists():
                    return typed
                print(f"[WARN] Path '{typed}' not found; falling back to online streaming.")
        except EOFError:
            pass
    return None


def maybe_install_numpy():
    global HAS_NUMPY, np
    if HAS_NUMPY:
        return
    if shutil.which("gcc"):
        return  # C helper is already fast on Linux/macOS
    try:
        print("Installing numpy once for ~20x faster audio processing...")
        subprocess.run([sys.executable, "-m", "pip", "install", "--quiet", "numpy"], check=False)
        import importlib
        np = importlib.import_module("numpy")
        HAS_NUMPY = True
    except Exception:
        pass


def main():
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass

    parser = argparse.ArgumentParser(description="Tadabburul Quran Bangla Audio Splitter")
    parser.add_argument("--surahs", help="Comma-separated Surahs/ranges, e.g. 5,6,21-40")
    parser.add_argument("--preset", choices=["missing", "all"], default="missing",
                        help="'missing' = 93 remaining Surahs (skips 1-4,7-20,36,56,67); 'all' = 1-114")
    parser.add_argument("--input", help="Local path to all-114.zip or folder of original MP3s")
    parser.add_argument("--stream", action="store_true", help="Stream online without prompting for local ZIP")
    parser.add_argument("--output", help="Custom output directory (default: ./output)")
    parser.add_argument("--workers", type=int, default=min(4, os.cpu_count() or 2),
                        help="Parallel worker processes (default: 4)")
    parser.add_argument("--force", action="store_true", help="Reprocess even if output files already exist")
    parser.add_argument("--keep-orig", action="store_true", help="Keep temporary original MP3s in ./cache")
    parser.add_argument("--no-demo-json", action="store_true", help="Skip building output/demo-data.json")
    parser.add_argument("--no-zips", action="store_true", help="Skip creating batch ZIPs in output/batches/")
    # Legacy positive flags accepted harmlessly
    parser.add_argument("--build-demo-json", action="store_true", help=argparse.SUPPRESS)
    parser.add_argument("--make-zips", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()

    global OUTPUT_DIR, BATCH_DIR
    if args.output:
        OUTPUT_DIR = Path(args.output).resolve()
        BATCH_DIR = OUTPUT_DIR / "batches"

    maybe_install_numpy()
    check_dependencies()
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    if not HAS_NUMPY:
        _try_get_c_lib()

    input_source = resolve_input_source(args.input, args.stream)
    surahs = parse_surah_list(args.surahs, args.preset)
    if not surahs:
        print("No Surahs selected.")
        return

    print(f"Target Surahs ({len(surahs)}): {surahs[0]}..{surahs[-1]} | Workers: {args.workers}")
    if not input_source:
        get_remote_zip_index()
    get_banglaquran_slug(1)

    report_lines = []
    outlier_surahs = []
    tasks = [(sid, input_source, args.force, args.keep_orig, str(OUTPUT_DIR)) for sid in surahs]

    if args.workers <= 1 or len(tasks) == 1:
        results = [process_one_surah(t) for t in tasks]
        for sid, msg, _, _, outliers in results:
            line = f"Surah {sid:03d}: {msg}" + (f" | outliers={outliers}" if outliers else "")
            print(line, flush=True)
            report_lines.append(line)
            if outliers:
                outlier_surahs.append((sid, outliers))
    else:
        with concurrent.futures.ProcessPoolExecutor(max_workers=args.workers) as ex:
            futs = {ex.submit(process_one_surah, t): t[0] for t in tasks}
            for fut in concurrent.futures.as_completed(futs):
                sid = futs[fut]
                try:
                    sid, msg, _, _, outliers = fut.result()
                    line = f"Surah {sid:03d}: {msg}" + (f" | outliers={outliers}" if outliers else "")
                except Exception as e:
                    line = f"Surah {sid:03d}: ERROR -> {e}"
                    outliers = []
                print(line, flush=True)
                report_lines.append(line)
                if outliers:
                    outlier_surahs.append((sid, outliers))

    (OUTPUT_DIR / "report.txt").write_text("\n".join(sorted(report_lines)) + "\n", "utf-8")
    print(f"\nSaved summary report to {OUTPUT_DIR / 'report.txt'}")
    if outlier_surahs:
        print(f"Surahs with potential alignment outliers to spot-check: {outlier_surahs}")

    if not args.no_demo_json:
        build_demo_data_json()
    if not args.no_zips:
        make_batch_zips()


if __name__ == "__main__":
    main()
