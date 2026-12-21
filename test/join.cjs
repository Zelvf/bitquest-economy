module.exports=async (page,username='Test'+crypto.randomUUID().slice(0,8))=>{
 if(await page.locator('#playNow').count())await page.locator('#playNow').click()
 await page.locator('#register').click()
 await page.locator('#password').fill(crypto.randomUUID())
 await page.locator('#username').fill(username)
 await page.locator('#submitAuth').click()
}
