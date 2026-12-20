module.exports=async (page,username='Test'+crypto.randomUUID().slice(0,8))=>{
 await page.locator('#username').fill(username)
 await page.locator('#joinGame button').click()
}
