# NOVIN VDS • S23

مبنای تأییدشدهٔ GitHub در آغاز کار 4918a7d در Draft PR شماره ۱۲ بود. برای دیدن آخرین ثبت مستندات از git log -1 و برای فایل‌های تغییرکرده از git diff --name-only 4918a7d HEAD استفاده کنید. پذیرش موارد جدید در انتظار مالک است.

## P0 مالی و نسخه

- پورت ۸۰۸۰ با مسیریابی محلی Vite به ریشه و محیط شاخه تحویل وصل شد. در نسخهٔ بازیابی فقط تنظیم توسعه و نشانگر محلی .novin-delivery.local اضافه شد. نسخهٔ قبلی تنظیمات در خروجی محلی recovery-config-before.txt نگهداری شده است. این تنظیم محلی در GitHub قرار نمی‌گیرد. پس از شروع مجدد، Vite مستقیماً از ریشه تحویل روی ۸۰۸۰ اجرا شد. پورت ۸۰۹۳ مبنای تحویل نیست. نشست تمیز Edge بدون Service Worker کنترل‌کننده آزمایش شد.
- ورودی شارژ همیشه تومان است. واحد نمایشی از تنظیم سراسری می‌آید. برآورد ریال فقط درگاه و شامل کارمزد است. قرارداد پرداخت نسخه یک همچنان payableToman سمت سرور را ارسال می‌کند. نسخه پذیرنده و تسویه نیازمند آزمون مستقل هستند.
- آزمون فرم با داده آزمایشی، دو زبان، هفت عرض، دو ارز، ارقام فارسی و عربی و لاتین، مقدار منفی، پاک‌کردن و جابه‌جایی روش‌ها موفق بود. TS2550 مربوط به replaceAll اصلاح و TypeScript مجدداً سبز شد. ۱۶۵ تست review و سه تست billing موفق بودند.

## آخرین نقطه توسعه و شواهد

آخرین ثبت کد 2a716da است. شناسه آخرین ثبت مستندات با git log -1 در شاخه codex/catalog-billing-review-20261207 قابل مشاهده است. وضعیت تحویل Draft شماره ۱۲ در Darklord2025/novinvds است. ریشه اجرای جاری، پوشه کاری novin-ui-billing/novinvds است. در صورت توقف سرویس محلی از همان ریشه با node_modules/.bin/vite.cmd --host 127.0.0.1 --port 8080 --strictPort اجرا کنید و شناسه را از /__novin_version بخوانید. فایل تولیدی supabase/functions/mcp/index.ts پیش از این تغییرات متفاوت بوده و داخل تحویل نیست.

- 1afb040 — اصلاح ورودی شارژ و معادل دلار، شامل WalletTopUpPage و funding-input و useServicePrice.
- 36b195c — تراکم، SVG محلی و فیلترها در ThemeContext و ProfileSettingsPage و CountryFlag و index.css.
- 42c7bce — ServiceExplorer و WHMCSServicesPage، DeviceManagement و InfrastructureReview، ServerProperties و قرارداد server-properties و panel-action، داده و آزمایش‌ها.
- 7c313bd — تأیید کامل بودن ردیف‌های اعتبار در panel-action، مدل و spending-forecast و WalletPage.
- 30ce13c — پوشش بصری در ScreenPrivacy، Header، HeaderMenus و index.css. دسترسی، فایل خروجی، کلیپ‌بورد و محتوای دلخواه مشمول تضمین پوشش نیستند.
- 2a716da — ServiceAddresses و آزمون کشور چند نشانی. مبنای پرچم ipCountries است و از کشور سرور حدس زده نمی‌شود.
- ۳۴ فایل در مقایسه با 4918a7d. فهرست دقیق با git diff --name-only 4918a7d HEAD قابل دریافت است. ماتریس اجرایی در انتهای OWNER_REQUIREMENTS_TRACEABILITY.md است.

### آزمون‌ها

- اجرای محلی typecheck، typecheck:edge، typecheck:node، test:review با ۱۶۵، test:billing با ۳، test:mcp با ۴ مورد و build موفق بود. هشدار حجم بسته اصلی ۵۰۳٫۵۳ کیلوبایت پیش از فشرده‌سازی شبکه و هشدار برچسب‌های react-helmet-async باقی است.
- معیار مرورگر Edge با پاسخ آزمایشی به جای حساب واقعی در scripts/owner-acceptance.mjs ثبت است. برای اجرای محلی متغیرهای OWNER_TEST_PORT و OWNER_EVIDENCE را برای ۸۰۸۰ و مسیر خروجی تعیین کنید. پرچم‌های OWNER_CHECK_IP، ENGLISH، FX، FUNDING، SERVICES، PERIODS، PRIVACY، FLAGS، OPS، SEARCH، CONNECTION و LABELS هر کدام با پیشوند OWNER_CHECK_ و مقدار 1 اجرا می‌شوند. مجموعه‌ها در چند اجرای مجزا بررسی شدند. آزمون نهایی پایه و IP در final-suite.log و پس از آن گروه پرچم‌ها در flags.log اجرا شد.
- شواهد خارج مخزن زیر output/master-1218 شامل review.html، remaining/measurements.json، remaining/currency.json، remaining/scan.json، before و after، services2، flags، periods و mask است. گالری در ۳۶۰ و ۱۴۰۰ با بارگذاری ۵۴ تصویر و سرریز افقی صفر بررسی شد.
- شکست‌های اصلاح‌شده شامل تداخل چت با صفحه بعد در موبایل، خطای انتظار قیمت نمونه هاست، اثر عنوان SVG بر آزمون نام سبد، انتخاب اشتباه کارت آماری در آزمون و خطای TypeScript اولیه بود. بازاجراها موفق شدند. اجرای /user-panel بدون ورود به /auth بازگشت. آزمون زنده مشتری دوم، کارمند مالی، پرداخت، اتصال دستگاه، پایگاه داده و مرورگر موبایل فیزیکی انجام نشده است.

### نقطه ادامه

اولویت با ردیف‌های باز M5 تا M13 و M18 و M19 است. از فیلترهای شخصی نام‌دار، بازگشت به موقعیت دقیق صفحه، اطلاعات سلامت و تکمیل اعلان‌های واقعی شروع شود. قرارداد فعلی دستگاه فقط بازه دو روز و حداکثر ۱۲۰ نمونه می‌دهد. پیش از تاریخچه بلندتر قرارداد نسخه‌دار و داده معتبر لازم است. در مرحله مالی، شمارش دقیق دفتر در حساب پرحجم و تفکیک مالکیت باید آزموده شود. هشدارهای پلکانی بودجه و هزینه‌های تفکیکی باقی‌اند. تغییر وضعیت واقعی بدهی، تعلیق، برداشت، فعال‌سازی رمزارز و نصب یا بازیابی وابسته به دسترسی آزمایشی مجاز هستند. برای وضعیت زیرساخت نیز خوراک معتبر نیاز است. هیچ‌یک از این موارد تأیید مالک یا مجوز انتشار ندارد.

## S24 · PARTIAL

Baseline 2460937 on codex/catalog-billing-review-20261207. Stabilization takes priority over new features. See GIT_REPOSITORY_AUDIT, ENVIRONMENT_SETUP, CART_PRODUCT_TEST_MATRIX, REGRESSION_TEST_MATRIX, KNOWN_ISSUES and CODEBASE_CLEANUP_REPORT. Evidence in output/stabilize-1219. Resume with remaining product paths and identity isolation. All prior unverified provider, finance, monitoring, marketplace and infrastructure work remains open.
