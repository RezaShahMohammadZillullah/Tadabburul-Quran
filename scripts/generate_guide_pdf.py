#!/usr/bin/env python3
"""Generates public/Features-and-Settings-Guide.pdf via headless Chromium with full Bengali HarfBuzz shaping."""

import base64
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOGO_PATH = ROOT / "public" / "tadabbur-logo.png"
OUT_HTML = ROOT / "scripts" / ".guide_build.html"
OUT_PDF = ROOT / "public" / "Features-and-Settings-Guide.pdf"
CHROME_BIN = "/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell"


def build_html(logo_data_uri: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="UTF-8" />
<title>Tadabburul Quran — Features and Settings Guide</title>
<style>
  @page {{
    size: A4;
    margin: 9mm 10mm 10mm 10mm;
  }}
  * {{
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }}
  body {{
    font-family: "Noto Sans Bengali", "Noto Sans", sans-serif;
    font-size: 9.2pt;
    line-height: 1.42;
    color: #0f172a;
    background: #ffffff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }}

  /* Header Banner */
  .hero {{
    background: linear-gradient(135deg, #065f46 0%, #064e3b 65%, #07261c 100%);
    border-radius: 12px;
    padding: 11px 16px;
    display: flex;
    align-items: center;
    gap: 13px;
    color: #ffffff;
    border-bottom: 3px solid #c5a049;
  }}
  .hero img {{
    width: 46px;
    height: 46px;
    border-radius: 10px;
    background: #07110e;
    padding: 3px;
    border: 1.5px solid #d4af37;
    flex-shrink: 0;
  }}
  .hero-title {{
    font-size: 16.5pt;
    font-weight: 700;
    letter-spacing: 0.1px;
    line-height: 1.2;
  }}
  .hero-sub {{
    font-size: 8.8pt;
    color: #d1fae5;
    margin-top: 2px;
  }}
  .meta-bar {{
    background: #f0fdf4;
    border: 1px solid #bbf7d0;
    border-radius: 8px;
    padding: 5px 11px;
    margin-top: 7px;
    margin-bottom: 9px;
    font-size: 8.2pt;
    color: #064e3b;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px;
  }}
  .meta-bar strong {{
    color: #065f46;
  }}

  /* Section Headings */
  h2.section-title {{
    font-size: 11pt;
    font-weight: 700;
    color: #065f46;
    border-bottom: 1.8px solid #10b981;
    padding-bottom: 3px;
    margin: 9px 0 6px 0;
  }}
  h3.sub-title {{
    font-size: 9.6pt;
    font-weight: 700;
    color: #047857;
    margin: 7px 0 4px 0;
  }}

  /* Lists */
  ul.clean {{
    list-style: none;
    padding-left: 0;
  }}
  ul.clean > li {{
    position: relative;
    padding-left: 13px;
    margin-bottom: 3.5px;
  }}
  ul.clean > li::before {{
    content: "•";
    position: absolute;
    left: 2px;
    top: 0;
    color: #059669;
    font-weight: 700;
  }}
  ul.nested {{
    list-style: none;
    padding-left: 12px;
    margin-top: 2px;
  }}
  ul.nested > li {{
    position: relative;
    padding-left: 11px;
    margin-bottom: 1.5px;
    font-size: 8.7pt;
    color: #1e293b;
  }}
  ul.nested > li::before {{
    content: "◦";
    position: absolute;
    left: 1px;
    color: #0d9488;
    font-weight: 700;
  }}

  /* Badge */
  .badge {{
    display: inline-block;
    background: #fef3c7;
    color: #92400e;
    border: 1px solid #f59e0b;
    font-size: 7.2pt;
    font-weight: 700;
    padding: 0 5px;
    border-radius: 4px;
    vertical-align: middle;
    margin-right: 3px;
  }}

  /* Tajweed Legend Box */
  .legend-box {{
    background: #f8fafc;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    padding: 6px 10px;
    margin: 4px 0 5px 0;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 3px 14px;
    font-size: 8.4pt;
    break-inside: avoid;
  }}
  .legend-item {{
    display: flex;
    align-items: center;
    gap: 6px;
  }}
  .dot {{
    width: 8px;
    height: 8px;
    border-radius: 50%;
    display: inline-block;
    flex-shrink: 0;
  }}
  .c-green {{ background: #059669; }}
  .c-amber {{ background: #d97706; }}
  .c-blue {{ background: #2563eb; }}
  .c-rose {{ background: #e11d48; }}
  .c-purple {{ background: #a855f7; }}

  .t-green {{ color: #059669; font-weight: 700; }}
  .t-amber {{ color: #d97706; font-weight: 700; }}
  .t-blue {{ color: #2563eb; font-weight: 700; }}
  .t-rose {{ color: #e11d48; font-weight: 700; }}
  .t-purple {{ color: #9333ea; font-weight: 700; }}

  /* Settings Grid */
  ol.settings-list {{
    padding-left: 16px;
    margin-top: 4px;
  }}
  ol.settings-list > li {{
    margin-bottom: 4px;
  }}

  /* Differentiator Cards */
  .diff-card {{
    background: #f0fdf4;
    border: 1px solid #bbf7d0;
    border-left: 3.5px solid #059669;
    border-radius: 7px;
    padding: 5.5px 9px;
    margin-bottom: 5px;
    font-size: 8.75pt;
    break-inside: avoid;
  }}
  .diff-card strong {{
    color: #065f46;
  }}

  .page-break {{
    page-break-before: always;
    break-before: page;
  }}

  .footer {{
    margin-top: 8px;
    padding-top: 5px;
    border-top: 1px solid #cbd5e1;
    text-align: center;
    font-size: 7.8pt;
    color: #475569;
  }}
</style>
</head>
<body>

  <!-- HERO HEADER -->
  <div class="hero">
    <img src="{logo_data_uri}" alt="Tadabburul Quran Logo" />
    <div>
      <div class="hero-title">তাদাব্বুরুল কুরআন (Tadabburul Quran)</div>
      <div class="hero-sub">কুরআন, হিফজ ও দৈনন্দিন ইবাদত সঙ্গী — পূর্ণাঙ্গ পরিচিতি, বৈশিষ্ট্য ও সেটিংস নির্দেশিকা (আপডেটেড সংস্করণ)</div>
    </div>
  </div>

  <div class="meta-bar">
    <span><strong>প্রস্তুতকারক:</strong> ভার্টেক্স ইঞ্জিনিয়ারিং (Vartex Engineering)</span>
    <span><strong>লাইভ অ্যাপ:</strong> https://tadabbur.vartexengg.com</span>
    <span><strong>অ্যাপস পোর্টাল:</strong> https://www.vartexengg.com/apps.html</span>
  </div>

  <!-- SECTION 1 -->
  <h2 class="section-title">১. অ্যাপটির মূল বৈশিষ্ট্যসমূহ (Core Features)</h2>

  <h3 class="sub-title">ক) পবিত্র কোরআন পাঠ, দ্বৈত লিপি, তাফসির ও তাজউইদ ব্যবস্থা</h3>
  <ul class="clean">
    <li>
      <span class="badge">আপডেটেড</span>
      <strong>পূর্ণাঙ্গ ১১৪টি সূরা ও দ্বৈত আরবি লিপি (উসমানী ↔ ইন্দো-পাক):</strong>
      স্পষ্ট উসমানী (Uthmani) লিপির পাশাপাশি পাঠ ভিউ, হিফজ, তাফসির ও আয়াত শেয়ার কার্ডে এক ক্লিকে দক্ষিণ এশীয় <strong>ইন্দো-পাক (Indo-Pak)</strong> লিপিতে পড়ার সুবিধা।
    </li>
    <li>
      <span class="badge">আপডেটেড</span>
      <strong>উসমানী, ইন্দো-পাক ও বাংলা উচ্চারণে অক্ষর-ভিত্তিক তাজউইদ রঙ:</strong>
      শুধু উসমানী নয়—ইন্দো-পাক আরবি ও বাংলা উচ্চারণেও পুরো শব্দ এক রঙ না করে প্রতিটি হরফ ও উচ্চারণ-অংশ (যেমন: রাহ<span class="t-rose">মা</span>নি, <span class="t-rose">হী</span>ম, হু<span class="t-purple">দাল</span>) অনুযায়ী ৫টি ম্যাচিং রঙে তাজউইদ দেখানো হয়:
      <div class="legend-box">
        <div class="legend-item"><span class="dot c-green"></span><span class="t-green">সবুজ:</span> গুন্নাহ ও ইদগাম বা-গুন্নাহ</div>
        <div class="legend-item"><span class="dot c-amber"></span><span class="t-amber">অ্যাম্বার/কমলা:</span> ইখফা ও ইক্বলাব</div>
        <div class="legend-item"><span class="dot c-blue"></span><span class="t-blue">নীল:</span> কলক্বলাহ</div>
        <div class="legend-item"><span class="dot c-rose"></span><span class="t-rose">গোলাপি/লাল:</span> মাদ্দ (দীর্ঘ স্বর / টান)</div>
        <div class="legend-item" style="grid-column: span 2;"><span class="dot c-purple"></span><span class="t-purple">হালকা বেগুনি:</span> ইদগাম বিলা-গুন্নাহ <em>(হামযাতুল ওয়াসল ও শামসিয়্যাহ আলাদা রঙ ছাড়াই স্বাভাবিক রাখা হয়েছে)</em></div>
      </div>
    </li>
    <li>
      <strong>ওয়াক্বফ (থামার) নিয়ম অনুযায়ী বাংলা উচ্চারণ ও নূরানী মাখরাজ নীতি:</strong>
      আয়াতের শেষে থামলে আরবি যেভাবে পড়া হয় (যেমন ‘তুকায্যিযিবানি’ → ‘তুকায্যিবান’), বাংলা উচ্চারণও স্বয়ংক্রিয়ভাবে সেভাবে দেখা যায়; পাশাপাশি ق/ك, ض/ط (দ্ব/ত্ব), ظ/ز/ذ/ج ও কলক্বলাহ হসন্ত মেনে পরিশীলিত উচ্চারণ নীতি অ্যাপের ভেতরেই দেওয়া আছে।
    </li>
    <li>
      <strong>শব্দে-শব্দে অডিও, তাজউইদ উচ্চারণ ও অর্থ (Word Inspector):</strong>
      যেকোনো আরবি শব্দে ট্যাপ করলে ওই নির্দিষ্ট শব্দের অডিও শোনার পাশাপাশি তাজউইদ রঙসহ বাংলা উচ্চারণ ও শব্দের অর্থ কার্ড আকারে দেখা যায়।
    </li>
    <li>
      <strong>একাধিক প্রামাণিক অনুবাদ ও তাফসির:</strong>
      <ul class="nested">
        <li><strong>বাংলা অনুবাদ (৪টি):</strong> তাইসিরুল কোরআন, শায়খ মুজিবুর রহমান (দারুসসালাম), রাওয়ায়ে আল-বায়ান (বায়ান ফাউন্ডেশন) ও ড. আবু বকর মুহাম্মদ যাকারিয়া।</li>
        <li><strong>ইংরেজি অনুবাদ (৩টি):</strong> Saheeh International, M.A.S. Abdel Haleem ও Mufti Taqi Usmani।</li>
        <li><strong>বাংলা তাফসির (৩টি):</strong> তাফসির ফাতহুল মাজিদ, তাফসির আহসানুল বায়ান ও তাফসির ড. আবু বকর যাকারিয়া।</li>
        <li><strong>ইংরেজি তাফসির (২টি):</strong> Tafsir Ibn Kathir (Abridged) ও Ma'arif al-Qur'an।</li>
      </ul>
    </li>
    <li>
      <span class="badge">বিস্তৃত</span>
      <strong>ভুল বোঝাবুঝি, রূপক ও অপব্যাখ্যা নিরসনে প্রামাণিক নোট (১৫টি আয়াত, ১০০% অফলাইন):</strong>
      বিতর্কিত বা রূপক অর্থের ভুল ব্যাখ্যা রোধে <strong>২:২২৩, ৪:৩৪, ২:১৯০–১৯১, ৯:৫, ২:২৫৬, ৪:৩, ২:২৮২, ৯:২৯, ৫:৩২, ৪২:১১, ২০:৫, ২৪:৩৫, ৪:২৪ এবং ২৩:৫–৬</strong> আয়াতের তাফসির মডালের শুরুতেই ক্লাসিক্যাল তাফসির (ইবনে কাসির, আত-তাবারি, ইমাম রাযী, আল-কুরতুবি ও ইবনে আশুর) থেকে সংগৃহীত রূপকের প্রকৃত অর্থ, শানে-নুযূল এবং প্রচলিত ভুল ধারণা বনাম সঠিক ব্যাখ্যা যুক্ত করা হয়েছে—যা অডিওতেও শোনা যায়।
    </li>
    <li>
      <strong>তাফসির অডিও রিডার ও অটো-স্ক্রল:</strong>
      তাফসির মডেলে পুরুষ ও নারী ভয়েস, প্লেব্যাক স্পিড (বাংলা পুরুষ কণ্ঠে 1x – 1.75x এবং ইংরেজি ও নারী কণ্ঠে 0.75x – 1.5x) ও চলমান অনুচ্ছেদে স্বয়ংক্রিয় স্ক্রল (Auto-Scroll) সুবিধা।
    </li>
    <li>
      <strong>বিশ্বখ্যাত ৬ জন কারীর মুরাত্তাল তেলাওয়াত ও আয়াত শেয়ার কার্ড:</strong>
      শায়খ আস-সুদাইস, আশ-শুরাইম, আদ-দোসারি, আল-আফাসি, আল-হুসারি ও আবদুল বাসিতের তেলাওয়াত (স্পিড কন্ট্রোল ও চলমান আয়াত/শব্দ হাইলাইটসহ); Share বাটনে ক্লিক করে উসমানী বা ইন্দো-পাক লিপিসহ এমারাল্ড-গোল্ড PNG আয়াত কার্ড ডাউনলোড বা শেয়ার করা যায়।
    </li>
    <li>
      <strong>বিষয়ভিত্তিক সূচিপত্র, সার্চ, বুকমার্ক ও সূরা নেভিগেশন:</strong>
      সূরা ও আয়াত সার্চ, সরাসরি আয়াত জাম্প, বিষয়ভিত্তিক সূচিপত্র, বুকমার্ক এবং সূরার নিচেই <strong>Prev / Next Surah</strong> নেভিগেশন বাটন।
    </li>
  </ul>

  <h3 class="sub-title">খ) হিফজুল কুরআন (মুখস্থকরণ ও নির্ভুল রিপিট সহায়ক)</h3>
  <ul class="clean">
    <li>
      <span class="badge">আপডেটেড</span>
      <strong>নির্ভুল রেঞ্জ রিপিট লুপ ও ভয়েস পরীক্ষা:</strong>
      নির্দিষ্ট সূরা, পারা (জুজ) বা আয়াত রেঞ্জ ইচ্ছামতো সংখ্যায় (১–১০০+ বার) রিপিট এবং 0.75x – 2x গতিতে শোনা—নির্ধারিত রাউন্ড শেষে ঠিক শেষ আয়াতেই স্বয়ংক্রিয়ভাবে থেমে যায়। লেখা লুকিয়ে (Blind Recall Mode) আত্ম-পরীক্ষা ও মাইক্রোফোনে তেলাওয়াত করে স্বয়ংক্রিয় ০–১০ স্কোর যাচাই করা যায়।
    </li>
    <li>
      <strong>দৈনিক স্ট্রিক, লক্ষ্যমাত্রা ও Needs Review তালিকা:</strong>
      দৈনিক ৫, ১০, ২০ বা ৩০ আয়াত অনুশীলনের লক্ষ্য ট্র্যাক এবং ভয়েস টেস্টে ৮/১০-এর কম স্কোর পাওয়া আয়াতগুলো আলাদা তালিকা থেকে এক ক্লিকে রিভিশন করার সুবিধা।
    </li>
  </ul>

  <h3 class="sub-title">গ) নামাজের সময়সূচি, সেহরি-ইফতার, হিজরি ক্যালেন্ডার ও কেবলা কম্পাস</h3>
  <ul class="clean">
    <li>
      <strong>লাইভ কাউন্টডাউন ও দ্বৈত ক্যালেন্ডার:</strong>
      ফজর, সূর্যোদয়, ইশরাক, যাওয়াল, যোহর, আসর, মাগরিব, ইশা ও সেহরি-ইফতারের সময়সূচি, একই ফরম্যাটে হিজরি-গ্রেগরিয়ান ক্যালেন্ডার, প্রতিদিনের আয়াত ও তাফসির।
    </li>
    <li>
      <strong>সুন্নাহ তেলাওয়াত ও কেবলা কম্পাস:</strong>
      ড্যাশবোর্ড থেকে সরাসরি সূরা আল-কাহফ (১৮:১, শুক্রবার হাইলাইটেড), আয়াতুল কুরসি (২:২৫৫) ও ৪ কুল; Great-Circle হিসাবে কাবার সঠিক ডিগ্রি-দূরত্ব ও লাইভ সেন্সর কেবলা কম্পাস।
    </li>
  </ul>

  <!-- PAGE 2 -->
  <div class="page-break"></div>

  <h3 class="sub-title" style="margin-top:0;">ঘ) নিরবচ্ছিন্ন পঠন (Screen Awake) ও নিরাপদ প্রস্থান (Exit Confirmation)</h3>
  <ul class="clean">
    <li>
      <span class="badge">নতুন</span>
      <strong>মোবাইল ডাবল কিপ-অ্যাওয়েক (Screen Keep-Awake):</strong>
      তেলাওয়াত বা হিফজের সময় মোবাইল ও ইনস্টল করা PWA অ্যাপের স্ক্রিন লক হওয়া রোধ করতে ডুয়েল ওয়েক-লক যুক্ত করা হয়েছে (তিলাওয়াত অডিওর কোনো ব্যাঘাত ছাড়াই স্ক্রিন চালু রাখে)।
    </li>
    <li>
      <span class="badge">নতুন</span>
      <strong>অ্যাপ থেকে নিরাপদ প্রস্থান কনফার্মেশন:</strong>
      হোম স্ক্রিন থেকে মোবাইলের ব্যাক বাটন চাপলে বা উপরের Exit আইকন/সেটিংস থেকে <strong>“বের হোন”</strong> চাপলে কনফার্মেশন ডায়ালগ (<em>না, থাকুন / হ্যাঁ, বের হোন</em>) আসে—হ্যাঁ চাপলে সকল অডিও ও স্ক্রিন অ্যাওয়েক বন্ধ করে অ্যাপটি নিরাপদে বন্ধ হয় (ব্যাকগ্রাউন্ডে চলতে থাকে না)।
    </li>
  </ul>

  <!-- SECTION 2 -->
  <h2 class="section-title">২. অ্যাপটিতে আপনি কী কী সেটিংস (Settings) করতে পারবেন?</h2>
  <ol class="settings-list">
    <li><strong>ভাষা নির্বাচন (Language) ও ডিসপ্লে থিম:</strong> ১ ক্লিকে বাংলা / English পরিবর্তন এবং লাইট মোড (Light) বা ডার্ক মোড (Dark) বেছে নেওয়া।</li>
    <li><strong>স্ক্রিন চালু রাখা (Keep Screen Awake) ও রিডিং ভিউ টগল:</strong> তেলাওয়াত/হিফজে স্ক্রিন চালু রাখা; আরবি, উচ্চারণ, অর্থ, তাজবিদ রঙ, ওয়াক্বফ উচ্চারণ এবং <strong>উসমানী ↔ ইন্দো-পাক আরবি লিপি</strong> আলাদাভাবে টগল করা।</li>
    <li><strong>ফন্ট সাইজ কাস্টমাইজেশন (Typography):</strong> লাইভ প্রিভিউ দেখে আরবি (24–48px), উচ্চারণ (12–24px) ও অর্থ (13–24px) ছোট-বড় করা ও রিসেট করা।</li>
    <li><strong>মাজহাব ও নামাজের হিসাব পদ্ধতি:</strong> আসরের জন্য হানাফি / স্ট্যান্ডার্ড (শাফিঈ, মালেকি, হাম্বলি) এবং করাচি, MWL, উম্মুল কুরা, মিশরীয় জরিপ, ISNA ও MUIS পদ্ধতি নির্বাচন।</li>
    <li><strong>হিজরি সমন্বয় ও লোকেশন:</strong> স্থানীয় চাঁদ দেখার সাথে মিলিয়ে হিজরি তারিখ -২ থেকে +২ দিন সমন্বয় এবং GPS বা ঢাকা-মক্কা-মদিনাসহ ১৮টি শহর নির্বাচন।</li>
    <li><strong>দৈনিক আয়াত, নামাজ ও সেহরি নোটিফিকেশন:</strong> দৈনিক আয়াত ছাড়াও ৫ ওয়াক্ত ফরজ নামাজ ও সেহরির শেষ সময়ের আলাদা অ্যালার্ট সুইচ, লিড-টাইম (ঠিক সময়ে / ৫ / ১০ / ১৫ / ৩০ মিনিট আগে) এবং টেস্ট অ্যালার্ট।</li>
    <li><strong>অফলাইন কোরআন, অডিও ও ১১৪ সূরার তাফসির ম্যানেজার:</strong> ১ ক্লিকে পুরো ১১৪ সূরা (~৭ MB), সূরাভিত্তিক অডিও এবং পছন্দের তাফসিরের সব ১১৪ সূরা অফলাইন সেভ, প্রোগ্রেস দেখা ও ক্যাশ পরিষ্কার করা।</li>
    <li><strong>অনুবাদ, তাফসির ও কারী নির্বাচন:</strong> বাংলা/ইংরেজি পছন্দের অনুবাদ, তাফসির ও ৬ জন কারীর মধ্য থেকে তেলাওয়াতকারী নির্ধারণ।</li>
    <li><strong>ইন-অ্যাপ গাইড (PDF), অ্যাপ শেয়ার ও নিরাপদ Exit:</strong> Settings থেকেই পূর্ণাঙ্গ গাইড PDF খোলা/ডাউনলোড, TopBar-এর Vartex আইকন থেকে ওয়েবসাইট ও প্রাইভেসি পলিসি দেখা, অ্যাপ লিংক কপি/শেয়ার ও নিরাপদে অ্যাপ বন্ধ করা।</li>
  </ol>

  <!-- SECTION 3 -->
  <h2 class="section-title">৩. বাজারের অন্যান্য অ্যাপের তুলনায় এই অ্যাপটি কেন আলাদা?</h2>

  <div class="diff-card">
    <strong>১. উসমানী ও ইন্দো-পাক উভয় লিপি এবং বাংলা উচ্চারণেও অক্ষর-ভিত্তিক তাজউইদ রঙ ও ওয়াক্বফ:</strong>
    বেশিরভাগ অ্যাপে তাজউইদ শুধু উসমানী আরবিতে থাকে। তাদাব্বুরুল কুরআন-এ উসমানীর পাশাপাশি ইন্দো-পাক লিপি ও বাংলা উচ্চারণেরও প্রতিটি নির্দিষ্ট অংশে (হালকা বেগুনি, লাল, সবুজ, নীল, কমলা) ম্যাচিং তাজউইদ রঙ এবং আয়াত শেষে ওয়াক্বফ উচ্চারণ যুক্ত রয়েছে।
  </div>

  <div class="diff-card">
    <strong>২. বহুল আলোচিত ও রূপক আয়াতগুলোর ১৫টি প্রামাণিক অফলাইন সুরক্ষা নোট:</strong>
    যে আয়াতগুলো নিয়ে প্রায়ই অপব্যাখ্যা বা অহেতুক বিতর্ক হয়, সেগুলোর জন্য কেবল শাব্দিক অনুবাদ না দিয়ে ক্লাসিক্যাল তাফসির, শানে-নুযূল এবং প্রচলিত ভুল ধারণা বনাম সঠিক ব্যাখ্যার একটি নিবেদিত অফলাইন নোট যুক্ত করা হয়েছে।
  </div>

  <div class="diff-card">
    <strong>৩. ভুল উচ্চারণ রোধে ‘সেফটি গার্ড’ ব্যবস্থা:</strong>
    আরবি না দেখে শুধু বাংলা বা ইংরেজি উচ্চারণে কোরআন পড়লে মারাত্মক ভুল হওয়ার ঝুঁকি থাকে। তাই আরবি বন্ধ রেখে একসাথে শুধু উচ্চারণ ও অর্থ নির্বাচন করা যায় না—যা শুদ্ধভাবে আরবি দেখে পড়তে উৎসাহিত করে।
  </div>

  <div class="diff-card">
    <strong>৪. বিজ্ঞাপন ও ট্র্যাকিং থেকে ১০০% মুক্ত ও ব্যাকগ্রাউন্ড-সেফ Exit:</strong>
    কোনো বিজ্ঞাপন, পপ-আপ বা লগইন বাধ্যবাধকতা নেই এবং কোনো ব্যক্তিগত ডেটা সার্ভারে সংগ্রহ করা হয় না। সমস্ত বুকমার্ক, সেটিংস ও হিফজ রেকর্ড কেবল আপনার ডিভাইসেই সংরক্ষিত থাকে এবং বের হওয়ার সময় কনফার্মেশন নিয়ে সব অডিও ও ওয়েক-লক বন্ধ করে।
  </div>

  <div class="diff-card">
    <strong>৫. এক অ্যাপেই পূর্ণাঙ্গ ইবাদত প্যাকেজ, অফলাইন স্বাধীনতা ও স্বয়ংক্রিয় আপডেট:</strong>
    কোরআন পাঠ, তাফসির ও তাফসির অডিও, আয়াত শেয়ার কার্ড, হিফজ লুপ-রিপিট ও ভয়েস-চেকার, নামাজ-সেহরি অ্যালার্ট ও কেবলা কম্পাস—সবকিছুই Android, iPhone, Windows (Microsoft Store) ও Mac-এ অফলাইনে ব্যবহার করা যায় এবং নতুন ফিচার স্বয়ংক্রিয়ভাবে ব্যাকগ্রাউন্ডে আপডেট হয়।
  </div>

  <div class="footer">
    © Vartex Engineering · Tadabburul Quran (তাদাব্বুরুল কুরআন) · https://tadabbur.vartexengg.com · zillullah@vartexengg.com
  </div>

</body>
</html>
"""


def main() -> None:
    logo_b64 = base64.b64encode(LOGO_PATH.read_bytes()).decode("ascii")
    html = build_html(f"data:image/png;base64,{logo_b64}")
    OUT_HTML.write_text(html, encoding="utf-8")

    cmd = [
        CHROME_BIN,
        "--headless",
        "--disable-gpu",
        "--no-sandbox",
        "--no-pdf-header-footer",
        f"--print-to-pdf={OUT_PDF}",
        OUT_HTML.resolve().as_uri(),
    ]
    subprocess.run(cmd, check=True)
    OUT_HTML.unlink(missing_ok=True)
    print(f"Generated {OUT_PDF} ({OUT_PDF.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
