async page=>{
  const origin="http://127.0.0.1:8080";
  const evidence=process.env.NOVINVDS_REVIEW_SCREENSHOTS;
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.route("**/*",route=>route.request().url().startsWith(origin+"/")?route.continue():route.abort());
  await page.setViewportSize({width:1360,height:940});
  for(const lang of ["en","fa"]){
    const fa=lang==="fa";
    if(fa)await page.setViewportSize({width:390,height:844});
    await page.goto(origin+"/__review/index.html?mode=multilocation&lab=device&lang="+lang);
    await page.getByRole("tab",{name:fa?"تنظیمات پیشرفته":"Advanced",exact:true}).click();
    await page.getByRole("combobox",{name:fa?"پروفایل پردازنده":"CPU profile"}).selectOption("sample-profile");
    await page.getByRole("button",{name:fa?"بررسی تغییر و هزینه":"Review change and price"}).click();
    const modal=page.getByRole("dialog");
    await modal.getByText(fa?"استعلام نمونه است؛ اجرای عملیات در این پیش‌نمایش غیرفعال است.":"Sample quote. Execution is disabled in this preview.").waitFor();
    if(evidence)await page.screenshot({path:evidence+"/device-config-"+lang+".png"});
    await page.keyboard.press("Escape");
    await page.getByRole("tab",{name:fa?"فراداده":"Meta",exact:true}).click();
    await page.getByRole("combobox",{name:fa?"ویرایش فراداده":"Edit metadata"}).selectOption("user.environment");
    await page.getByRole("textbox",{name:fa?"مقدار فراداده":"Metadata value"}).fill("qa");
    await page.getByRole("button",{name:fa?"بررسی تغییر و هزینه":"Review change and price"}).click();
    await modal.waitFor();await page.keyboard.press("Escape");
    await page.goto(origin+"/__review/index.html?mode=panel&tab=wallet-topup&lab=tron&lang="+lang);
    await page.getByRole("radio",{name:fa?"ارز دیجیتال":"Cryptocurrency",exact:true}).check();
    await page.getByRole("textbox",{name:fa?"مبلغ":"Amount",exact:true}).fill(fa?"۵۰۰۰۰":"50000");
    await page.getByRole("button",{name:fa?"ادامه":"Continue",exact:true}).click();
    await page.getByText(/^DEMO-TRON-/).waitFor();
    const address=await page.getByText(/^DEMO-TRON-/).innerText();
    await page.reload();await page.getByText(address,{exact:true}).waitFor();
    await page.getByText(fa?"پیگیری انتقال یا شبکهٔ اشتباه":"Report a transfer or wrong network",{exact:true}).click();
    await page.getByLabel(fa?"شبکهٔ استفاده‌شده":"Network used").selectOption("ethereum");
    await page.getByLabel(fa?"شناسه تراکنش":"Transaction hash",{exact:true}).fill("f".repeat(64));
    if(!await page.getByRole("button",{name:fa?"ثبت یا مشاهده تیکت مرتبط":"Open or find billing ticket"}).isDisabled())throw Error("Preview must not file real tickets");
    if(evidence)await page.screenshot({path:evidence+"/crypto-review-"+lang+".png"});
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error("Horizontal overflow "+lang);
  }
  if(errors.length)throw Error(errors.join("\n"));
  return ["CPU configuration quote and metadata draft in EN and FA","Unpayable TRON review address persisted after reload in EN and FA","desktop and mobile layout"];
}
