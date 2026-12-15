'use strict';

// The calendar controls dates and lineups. Only verified names and aliases inherit profiles.
const Performers = (() => {
  const artists = [
    {
      name: "Jackie Don Loe",
      aliases: ["Jackie Don Loe ~ Guitarist"],
      links: [
        ["Instagram", "https://www.instagram.com/jackiedonloe/"],
        ["Facebook", "https://www.facebook.com/profile.php?id=100045936021351"],
        ["ReverbNation", "https://www.reverbnation.com/jackiedonloe"],
        ["Apple Music", "https://music.apple.com/us/artist/jackie-don-loe/350793624"],
        ["KNON radio", "https://spinitron.com/KNON-NOW/dj/170216/Jackie-Don-Loe"],
      ],
      contact: [
        ["mojoseedmusic@gmail.com", "mailto:mojoseedmusic@gmail.com"],
      ],
      watch: [
        ["Feels Like Rain", "https://www.youtube.com/watch?v=0b6CP_utA2M"],
        ["Acoustic at The Goat", "https://www.youtube.com/watch?v=y86eG2JS1eM"],
        ["The Wind Cries Mary", "https://www.youtube.com/watch?v=cj7jLWgJFTs"],
      ],
    },
    {
      name: "Big City Outlaws",
      aliases: ["Big City Outlaws Band"],
      links: [
        ["Website", "https://www.bigcityprobands.com/bands/big-city-outlaws/"],
        ["Instagram", "https://www.instagram.com/bigcityoutlaws/"],
        ["Facebook", "https://www.facebook.com/BigCityOutlaws/"],
        ["YouTube", "https://www.youtube.com/channel/UCR6i9LNX_C-qIL-qOJxddEw"],
        ["Spotify", "https://open.spotify.com/track/4es6UPXfQlzNGr1EOivKef"],
        ["Apple Music", "https://music.apple.com/us/artist/big-city-outlaws/6794515252"],
        ["Linktree", "https://linktr.ee/bigcityoutlaws"],
      ],
      booking: [
        ["Booking form", "https://www.bigcityprobands.com/contact/"],
        ["bigcityprobands@gmail.com", "mailto:bigcityprobands@gmail.com"],
        ["(972) 354-1494", "tel:+19723541494"],
      ],
      watch: [
        ["Band reel", "https://www.youtube.com/watch?v=IC6HlQYztOI"],
        ["Rockwall concert", "https://www.youtube.com/playlist?list=PLKbIZkKkgsZOTWk0IBVstJ1NTn9vIdykG"],
      ],
    },
    {
      name: "Empiires",
      aliases: ["Empiires Official"],
      links: [
        ["Instagram", "https://www.instagram.com/empiiresofficial/"],
        ["Facebook", "https://www.facebook.com/empiiresofficial"],
        ["X", "https://twitter.com/empiiresofcl"],
        ["YouTube", "https://www.youtube.com/channel/UCb_fveX1jJpatVXO9T9MoLw"],
        ["Spotify", "https://open.spotify.com/album/6U9njcT7AvSLNeUFUyKXxw"],
        ["Apple Music", "https://music.apple.com/us/artist/empiires/1543960592"],
        ["Bandsintown", "https://www.bandsintown.com/a/15482378-empiires"],
      ],
      booking: [
        ["GigSalad", "https://www.gigsalad.com/empiires_dallas"],
        ["bookings@rockandrollband.org", "mailto:bookings@rockandrollband.org"],
        ["(817) 952-6696", "tel:+18179526696"],
      ],
      watch: [
        ["Live at Third Rail", "https://www.instagram.com/p/Ddu7EU7Dagf/"],
        ["Through the Flames · Lyrics", "https://www.youtube.com/watch?v=ilzr8VqFnn4"],
      ],
    },
    {
      name: "The Songs Remain",
      aliases: ["The Song Remains"],
      watch: [
        ["Live at Tolbert’s", "https://www.instagram.com/p/DfY65JnxmSU/"],
      ],
    },
    {
      name: "Ashmore",
      aliases: ["Ashmore Rocks"],
      links: [
        ["Website", "https://ashmorerocks.com/"],
        ["Facebook", "https://www.facebook.com/ashmorerocks"],
        ["Instagram", "https://www.instagram.com/ashmorerocks/"],
        ["YouTube", "https://www.youtube.com/ashmorerocks"],
        ["ReverbNation", "https://www.reverbnation.com/ashmorerocks"],
      ],
      watch: [
        ["Live at Tolbert’s", "https://www.instagram.com/p/DdsxU9IFg9N/"],
        ["Stranglehold", "https://www.youtube.com/watch?v=SRJddAKi9Uo"],
      ],
      booking: [
        ["ashmorerocks@hotmail.com", "mailto:ashmorerocks@hotmail.com"],
        ["EVA", "https://bookwitheva.com/entertainment/6887b5c5beb6c"],
      ],
    },
    {
      name: "Sleigher",
      watch: [
        ["Live at Airport Cities VFW", "https://www.instagram.com/p/DgnwvFqNOib/"],
      ],
    },
    {
      name: "Trinity River Ramblers",
      aliases: ["TR Ramblers"],
      links: [
        ["Website", "https://trinityriverramblers.net/"],
        ["Facebook", "https://www.facebook.com/TRRamblers/"],
      ],
      watch: [
        ["Trinity River Ramblers live", "https://www.youtube.com/watch?v=vCRNfcGyucg"],
      ],
      booking: [
        ["trramblers@gmail.com", "mailto:trramblers@gmail.com"],
        ["(817) 992-6801", "tel:+18179926801"],
      ],
    },
    {
      name: "Chad Stockslager",
      project: [
        ["Band website", "https://bastardsofsoul.com/"],
        ["Instagram", "https://www.instagram.com/bastardsofsoul/"],
        ["Facebook", "https://www.facebook.com/bastardsofsoul/"],
        ["X", "https://twitter.com/bastardsofsoul"],
        ["TikTok", "https://www.tiktok.com/@bastardsofsoul"],
        ["YouTube", "https://www.youtube.com/@skylarksoulco"],
        ["Bandcamp", "https://bastardsofsoul.bandcamp.com/"],
      ],
      links: [
        ["Podcast interview", "https://podcasts.apple.com/us/podcast/ep-26-smoochin-and-such-chad-stockslager/id1564106334?i=1000666009761"],
      ],
      watch: [
        ["Just a Little Bit · Bastards of Soul", "https://www.youtube.com/watch?v=qA2e6VQdkus"],
        ["Taken for a Ride · Piano", "https://www.youtube.com/watch?v=y-y4PyxmL94"],
      ],
    },
    {
      name: "Clara Mitchell",
      aliases: ["Clara Mitchell on Fiddle"],
      links: [
        ["Instagram", "https://www.instagram.com/claramitchellfiddle/"],
        ["Generation Blue on Bandcamp", "https://generationblue.bandcamp.com/album/live-at-oakdale-park"],
      ],
      watch: [
        ["One More Time", "https://www.youtube.com/watch?v=9hdxZRrl7pc"],
        ["Fiddle contest solo", "https://www.youtube.com/watch?v=OW-DazmUP9Q&t=34m53s"],
      ],
    },
    {
      name: "Texas Flood",
      aliases: ["Tommy Katona & Texas Flood", "Tommy Katona and Texas Flood"],
      links: [
        ["Website", "https://www.texasflood.net/"],
        ["Facebook", "https://www.facebook.com/TexasFloodTX"],
        ["Instagram", "https://www.instagram.com/TexasFloodTX"],
        ["X", "https://twitter.com/TexasFloodTX"],
        ["YouTube", "https://www.youtube.com/user/VoodooBlueSRV/"],
        ["Tommy Katona Instagram", "https://www.instagram.com/tommykatona/"],
        ["Tommy Katona YouTube", "https://www.youtube.com/c/tommykjr"],
      ],
      booking: [
        ["shague@blueravenartists.com", "mailto:shague@blueravenartists.com"],
        ["(630) 793-5006", "tel:+16307935006"],
      ],
      watch: [
        ["Cheap Sunglasses at Tolbert’s", "https://www.youtube.com/watch?v=QXPJKpmcp50&t=8s"],
        ["Tommy Katona & Texas Flood", "https://www.youtube.com/watch?v=2it8ehIeX8k"],
      ],
    },
    {
      name: "Wes Jeans",
      links: [
        ["Facebook", "https://www.facebook.com/wesjeans/"],
        ["X", "https://x.com/wesjeans"],
        ["Apple Music", "https://music.apple.com/us/artist/wes-jeans/185005658"],
        ["Spotify", "https://open.spotify.com/artist/49Y3CGwREaoMmfhLFfLBEQ"],
        ["Bandsintown", "https://www.bandsintown.com/a/152168-wes-jeans"],
      ],
      booking: [
        ["Booking form", "https://www.farwesttalenttx.com/booking.php?artist=wes-jeans"],
        ["booking@farwesttalent.com", "mailto:booking@farwesttalent.com"],
        ["Text (432) 538-4009", "sms:+14325384009"],
      ],
      watch: [
        ["Live in Dallas", "https://www.youtube.com/watch?v=n0nzT6UGO50"],
      ],
    },
  ];
  const byName = new Map();
  const key = name => String(name || '').normalize('NFKC').replace(/[’‘]/g, "'")
    .trim().toLowerCase().replace(/\s+/g, ' ');
  for (const artist of artists) {
    for (const name of [artist.name, ...(artist.aliases || [])]) byName.set(key(name), artist);
  }

  function webLink(value) {
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' && !url.username && !url.password) return url;
    } catch { /* No usable artist page was supplied. */ }
    return null;
  }

  function profilesFor(name, suppliedUrl) {
    const exact = byName.get(key(name));
    const parts = exact ? [exact] : String(name || '').split(/\s+\+\s+|\s+(?:with|feat\.?|featuring)\s+/i)
      .map(part => byName.get(key(part))).filter(Boolean);
    const found = [...new Set(parts)];
    const supplied = webLink(suppliedUrl);
    if (!supplied) return found;
    const canonical = value => value.replace(/\/$/, '');
    if (found.some(artist => ['watch','links','booking','contact','project'].some(group =>
      artist[group]?.some(([,href]) => canonical(href) === canonical(supplied.href))))) return found;

    // An editor can supply a new artist page without losing existing videos or contacts.
    const host = supplied.hostname.replace(/^www\./, '');
    const label = ({__proto__: null, 'facebook.com':'Facebook', 'instagram.com':'Instagram', 'tiktok.com':'TikTok',
      'youtube.com':'YouTube', 'youtu.be':'YouTube', 'x.com':'X'})[host] || 'Website';
    const link = [label, supplied.href];
    if (exact) return [{...exact, links:[link, ...(exact.links || []).filter(([item]) => item !== label)]}];
    return [{name, links:[link]}, ...found];
  }

  function render(name, suppliedUrl, escape) {
    const groups = {watch:'Watch', links:'Links', booking:'Booking', contact:'KNON email', project:'Bastards of Soul'};
    const profiles = profilesFor(name, suppliedUrl);
    if (!profiles.length) return '';
    const row = (artist, type) => {
      const items = artist[type];
      if (!items?.length) return '';
      const links = items.map(([label, href]) => {
        const external = !!webLink(href);
        const protocol = href.split(':')[0];
        if (!external && !/^(?:mailto:[^?\s]+@[^?\s]+|(?:tel|sms):\+\d{10,15})$/.test(href)) return '';
        const platform = href.includes('instagram.com/') ? 'Instagram' : 'YouTube';
        const hint = type === 'watch' ? ' on ' + platform : '';
        const action = ({tel:'Call ',sms:'',mailto:'Email '})[protocol] || '';
        const title = action + label + hint + ' — ' + artist.name;
        const icon = type === 'watch' ? '<svg aria-hidden="true" viewBox="0 0 16 16"><path fill="currentColor" d="M3 1 15 8 3 15Z"/></svg>' : '';
        return `<a class="performer-link" href="${escape(href)}" aria-label="${escape(title)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${icon}<span>${escape(label)}</span></a>`;
      }).join('');
      return `<div class="performer-row"><dt>${groups[type]}</dt><dd>${links}</dd></div>`;
    };
    return `<div class="performer-list">${profiles.map(artist =>
      `<section class="performer-profile" aria-label="${escape(artist.name)}"><h4>${escape(artist.name)}</h4><dl>${Object.keys(groups).map(type => row(artist,type)).join('')}</dl></section>`
    ).join('')}</div>`;
  }

  return {profilesFor, render};
})();
if (typeof window !== 'undefined') window.Performers = Performers;
if (typeof module !== 'undefined' && module.exports) module.exports = Performers;
