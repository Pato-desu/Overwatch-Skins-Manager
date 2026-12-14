import * as cheerio from 'cheerio';
import fs from 'fs';

async function scrapeHeroSkins(heroName) {
  // Wiki URLs use underscores and specific encoding
  const encodedName = encodeURIComponent(heroName).replace(/%20/g, '_');
  const apiUrl = `https://overwatch.fandom.com/api.php?action=parse&page=${encodedName}/Cosmetics&format=json&prop=text`;
  console.log(`Scraping via API: ${apiUrl}...`);
  try {
    const res = await fetch(apiUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
      }
    });
    if (!res.ok) {
      console.error(`Failed to fetch ${heroName} API: ${res.status}`);
      return [];
    }
    const data = await res.json();
    if (!data.parse || !data.parse.text) {
      console.error(`No parse data for ${heroName}`);
      return [];
    }
    
    const html = data.parse.text['*'];
    const $ = cheerio.load(html);
    
    const skins = [];
    
    // Find the Skins section. It usually starts with an h2 containing a span with id="Skins"
    const skinsHeader = $('h2').filter((i, el) => {
      return $(el).find('#Skins').length > 0 || $(el).text().trim() === 'Skins';
    });
    
    // Also find Overwatch League Teams section
    const owlHeader = $('h2').filter((i, el) => {
      return $(el).find('#Overwatch_League_Teams').length > 0 || $(el).text().trim() === 'Overwatch League Teams';
    });
    
    if (skinsHeader.length === 0 && owlHeader.length === 0) {
      console.warn(`Could not find Skins or OWL section for ${heroName}, falling back to all tables`);
    }
    
    let targetElements = $();
    if (skinsHeader.length > 0) {
      targetElements = targetElements.add(skinsHeader).add(skinsHeader.nextUntil('h2'));
    }
    if (owlHeader.length > 0) {
      targetElements = targetElements.add(owlHeader).add(owlHeader.nextUntil('h2'));
    }
    
    const finalElements = targetElements.length > 0 ? targetElements : $('table.wikitable, table.mw-collapsible');
    
    finalElements.each((i, el) => {
      const tables = $(el).is('table') ? $(el) : $(el).find('table.wikitable, table.mw-collapsible');
      
      tables.each((k, table) => {
        const rows = $(table).find('tr');
        let currentRarity = 'Epic';
        let currentEvents = []; // Array of { name, colspan }
        
        rows.each((j, row) => {
          const ths = $(row).find('th');
          if (ths.length > 0) {
            currentEvents = [];
            ths.each((_, th) => {
              const thText = $(th).text().trim().replace(/[\u200E\u200F\u202A-\u202E]/g, '').replace(/\s+/g, ' ');
              
              // Check for rarity
              if (thText.includes('Common')) currentRarity = 'Common';
              else if (thText.includes('Rare')) currentRarity = 'Rare';
              else if (thText.includes('Epic')) currentRarity = 'Epic';
              else if (thText.includes('Legendary')) currentRarity = 'Legendary';
              else if (thText.includes('Mythic')) currentRarity = 'Mythic';
              
              // Extract event name
              let eventName = 'Uncategorized';
              const match = thText.match(/([a-zA-Z0-9\s'-]+)/);
              if (match) {
                eventName = match[1].trim();
                // Clean up common prefixes/suffixes
                eventName = eventName.replace(/^(Common|Rare|Epic|Legendary|Mythic)\s*-\s*/i, '');
                eventName = eventName.replace(/\s*\d+$/, '').trim(); // Remove trailing numbers (prices)
              }
              
              currentEvents.push({
                name: eventName,
                colspan: parseInt($(th).attr('colspan') || '1', 10)
              });
            });
            return;
          }
          
          const tds = $(row).find('td');
          
          // Check if it's a grid layout (multiple skins in one row, or name in <b>)
          const isGrid = tds.length > 0 && tds.find('b').length > 0;
          
          if (isGrid) {
            let currentColumn = 0;
            tds.each((m, td) => {
              const tdColspan = parseInt($(td).attr('colspan') || '1', 10);
              
              // Find which event this td belongs to based on currentColumn
              let event = 'Uncategorized';
              let eventColumnStart = 0;
              for (const ev of currentEvents) {
                if (currentColumn >= eventColumnStart && currentColumn < eventColumnStart + ev.colspan) {
                  event = ev.name;
                  break;
                }
                eventColumnStart += ev.colspan;
              }
              currentColumn += tdColspan;
              
              const nameEl = $(td).find('b').first();
              const name = nameEl.text().trim();
              if (!name || name === 'Weapons:') return;
              
              let image = $(td).find('img').attr('data-src') || $(td).find('img').attr('src');
              if (image && image.includes('/revision/')) {
                image = image.split('/revision/')[0];
              }
              
              if (name && image && !skins.some(s => s.name === name)) {
                const lowerName = name.toLowerCase();
                const esportsTeams = [
                  'reign', 'uprising', 'hunters', 'fuel', 'mayhem', 'charge', 'spark', 
                  'outlaws', 'spitfire', 'gladiators', 'valiant', 'excelsior', 'eternal', 
                  'fusion', 'shock', 'dynasty', 'dragons', 'justice', 'titans', 'infernal', 'defiant'
                ];
                
                const isEsportsTeam = esportsTeams.some(team => lowerName.includes(team));
                const isGenericEsports = lowerName.includes('overwatch league') || lowerName.includes('contenders') || 
                                        lowerName.includes('world cup') || lowerName.includes('overwatch esports');

                // Exclude specific team skins, but allow generic esports if they aren't team-specific
                if (isEsportsTeam) return;

                let rarity = currentRarity;
                
                if (event === 'Standard' || event === 'uncategorized' || event === 'UNCATEGORIZED' || event === 'Free' || event === 'Common' || event === 'Rare' || event === 'Epic' || event === 'Legendary' || event === 'Mythic') {
                  event = 'Uncategorized';
                }

                if (lowerName === 'overwatch' || lowerName === 'overwatch 2' || lowerName === 'classic') {
                  event = 'Default';
                  rarity = 'Common';
                }

                skins.push({
                  name,
                  image,
                  rarity,
                  event,
                  price: ''
                });
              }
            });
          } else if (tds.length >= 2) {
            // Standard row-based layout
            const name = $(tds[0]).text().trim();
            if (!name) return;

            const rarity = $(tds[1]).text().trim() || currentRarity;
            const price = tds.length >= 3 ? $(tds[2]).text().trim() : '';
            // Check for specific themes that should be events
            const lowerName = name.toLowerCase();
            const esportsTeams = [
              'reign', 'uprising', 'hunters', 'fuel', 'mayhem', 'charge', 'spark', 
              'outlaws', 'spitfire', 'gladiators', 'valiant', 'excelsior', 'eternal', 
              'fusion', 'shock', 'dynasty', 'dragons', 'justice', 'titans', 'infernal', 'defiant'
            ];
            
            const isEsportsTeam = esportsTeams.some(team => lowerName.includes(team));
            const isGenericEsports = lowerName.includes('overwatch league') || lowerName.includes('contenders') || 
                                    lowerName.includes('world cup') || lowerName.includes('overwatch esports');

            if (isEsportsTeam) return;

            let event = tds.length >= 4 ? $(tds[3]).text().trim() : 'Uncategorized';
            let finalRarity = rarity;
            
            if (event === 'Standard' || event === 'uncategorized' || event === 'UNCATEGORIZED') event = 'Uncategorized';

            if (lowerName.includes('sakura')) event = 'Sakura';
            else if (lowerName.includes('poolside') || lowerName.includes('beach') || lowerName.includes('lifeguard') || lowerName.includes('surf') || lowerName.includes('cabana')) event = 'Summer Games';
            else if (lowerName.includes('royal')) event = 'Royal';
            else if (lowerName.includes('halloween') || lowerName.includes('witch') || lowerName.includes('ghost') || lowerName.includes('ghoul') || lowerName.includes('zombie') || lowerName.includes('vampire') || lowerName.includes('mummy') || lowerName.includes('demon')) event = 'Halloween Terror';
            else if (lowerName.includes('winter') || lowerName.includes('snow') || lowerName.includes('ice') || lowerName.includes('frost') || lowerName.includes('gingerbread') || lowerName.includes('polar')) event = 'Winter Wonderland';
            else if (lowerName.includes('lunar') || lowerName.includes('new year') || lowerName.includes('tal')) event = 'Lunar New Year';
            else if (lowerName === 'overwatch' || lowerName === 'overwatch 2' || lowerName === 'classic') {
              event = 'Default';
              finalRarity = 'Common';
            }
            else if (lowerName.includes('ultrawatch')) event = 'Ultrawatch';
            else if (lowerName.includes('mirrorwatch') || lowerName.includes('arch-commandant')) event = 'Mirrorwatch';
            else if (isGenericEsports) event = 'Overwatch Esports';

            let image = $(tds[0]).find('img').attr('data-src') || $(tds[0]).find('img').attr('src');
            if (!image) {
              image = $(tds[1]).find('img').attr('data-src') || $(tds[1]).find('img').attr('src');
            }

            if (image) {
              if (image.startsWith('data:')) {
                const otherImg = $(tds[0]).find('img').filter((_, img) => !$(img).attr('src')?.startsWith('data:'));
                image = otherImg.length > 0 ? otherImg.attr('src') : $(tds[0]).find('img').attr('src');
              }
              if (image && image.includes('/revision/')) {
                image = image.split('/revision/')[0];
              }
            }
            
            if (name && image && !skins.some(s => s.name === name)) {
              skins.push({
                name,
                image,
                rarity: finalRarity,
                event,
                price
              });
            }
          }
        });
      });
    });
    
    return skins;
  } catch (err) {
    console.error(`Error scraping ${heroName}:`, err);
    return [];
  }
}

async function main() {
  const skinsData = JSON.parse(fs.readFileSync('./src/data/skins.json', 'utf8'));
  
  const res = await fetch('https://overfast-api.tekrop.fr/heroes');
  const heroes = await res.json();
  
  console.log('Total heroes from API:', heroes.length);
  console.log('Total heroes in skins.json:', Object.keys(skinsData).length);
  
  const missing = heroes;
  
  console.log('Heroes to update:', missing.map(h => h.name));
  
  for (const hero of missing) {
    const skins = await scrapeHeroSkins(hero.name);
    if (skins.length > 0) {
      const key = hero.key.toLowerCase().replace(/[^a-z0-9]/g, '');
      skinsData[key] = skins;
      console.log(`Added ${skins.length} skins for ${hero.name}`);
    } else {
      console.log(`No skins found for ${hero.name}`);
    }
    // Add a small delay to avoid rate limiting
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  
  fs.writeFileSync('./src/data/skins.json', JSON.stringify(skinsData, null, 2));
  console.log('Done!');
}

main();
