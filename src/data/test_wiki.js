import * as cheerio from 'cheerio';
fetch('https://overwatch.fandom.com/api.php?action=parse&page=Ana/Cosmetics&format=json&prop=text')
  .then(r => r.json())
  .then(data => {
    const $ = cheerio.load(data.parse.text['*']);
    const table = $('table.mw-collapsible').first();
    console.log(`Row 17 HTML: ${table.find('tr').eq(17).html()}`);
    console.log(`Row 18 HTML: ${table.find('tr').eq(18).html()}`);
  });
