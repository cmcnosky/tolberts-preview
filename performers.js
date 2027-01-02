'use strict';

// The calendar controls dates and lineups. Only verified names and aliases inherit profiles.
const Performers = (() => {
  const artists = [
    // Websites and profiles are independent of the dates below. A returning
    // act keeps its own links without inheriting a previous concert listing.
    {
      name: 'The Alternatives',
      links: [
        ['Website', 'https://thealternativestribute.com/'],
        ['Facebook', 'https://www.facebook.com/TheAlternativesTribute']
      ]
    },
    {
      name: 'David Carr Jr.',
      aliases: ['David Carr Jr', 'David Carr, Jr.'],
      links: [
        ['Website', 'https://davidcarrjr.com/'],
        ['YouTube', 'https://www.youtube.com/@davidcarrjr9566'],
        ['Facebook', 'https://www.facebook.com/bigtoerecords'],
        ['Calendar', 'https://davidcarrjr.com/calendar/']
      ]
    },
    {
      name: 'Zuriel Merek',
      links: [
        ['Website', 'https://zurielmerek.com/'],
        ['Instagram', 'https://www.instagram.com/zurielmerek/'],
        ['Facebook', 'https://www.facebook.com/zurielmerek'],
        ['YouTube', 'https://www.youtube.com/user/zurielmerek'],
        ['Tour', 'https://zurielmerek.com/tour']
      ]
    },
    {
      name: 'Jet Poets',
      links: [['Facebook', 'https://www.facebook.com/jetpoetsacoustic']]
    },
    {
      name: 'The Brad Thompson Band',
      aliases: ['Brad Thompson Band'],
      links: [
        ['Website', 'https://bradthompson.com/'],
        ['YouTube', 'https://www.youtube.com/c/BradThompsonMusic'],
        ['Facebook', 'https://www.facebook.com/BradThompsonMusic/'],
        ['Instagram', 'https://www.instagram.com/bradthompsonband/'],
        ['Shows', 'https://bradthompson.com/shows/']
      ]
    },
    {
      name: 'Chicago Tribute Authority',
      aliases: ['Chicago Tribute Authority Texas'],
      links: [
        ['Website', 'https://chicagotributeband.com/'],
        ['Facebook', 'https://www.facebook.com/profile.php?id=100042242383357'],
        ['YouTube', 'https://youtu.be/uQL4_idkoOg']
      ]
    },
    {
      name: 'Escape',
      links: [
        ['Facebook', 'https://www.facebook.com/EscapeDFW'],
        ['Band profile', 'https://www.thebash.com/journey-tribute-band/escaperocks']
      ]
    },
    {
      name: 'Jerry Don Branch',
      links: [['Website', 'https://jdb-music.com/']],
      watch: [['Harvest Moon', 'https://www.youtube.com/watch?v=6f6P_IsJozI']]
    },
    {
      name: "Jackie Don Loe",
      aliases: ["Jackie Don Loe ~ Guitarist", "Jackie Don Loe Band"],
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
      projectName: "Bastards of Soul",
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
      ],
      projectName: "Tommy Katona",
      project: [
        ["Instagram", "https://www.instagram.com/tommykatona/"],
        ["YouTube", "https://www.youtube.com/c/tommykjr"],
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

  // Exact identities, never a fuzzy match against another tribute act. X/Y are
  // CSS focal points. Keep groups together when a thumbnail is narrower than the band.
  const photos = new Map([
    // Grapevine Rocks Live, Gary's Rock Run, DbNA6WHtFmB, and GRL's Jackie Don Loe archive.
    ['the alternatives', ['bill/the-alternatives.webp', 50, 37, 'stage']],
    ['jackie don loe', ['bill/jackie-don-loe.webp', 50, 32, 'guitar']],
    // https://chicagotributeband.com/wp-content/uploads/waco05102024-scaled.jpg
    ['chicago tribute authority', ['bill/chicago-tribute-authority.jpg', 50, 64, 'wide']],
    // http://www.escaperocks.com/images/13_esc_lc.jpg
    ['escape', ['bill/escape.jpg', 36, 50, 'wide']],
    // Other return bookings in the GRL and restaurant photo archives.
    ['incognito', ['bill/incognito.webp', 50, 30]],
    ['byron haynie', ['artist-byron-haynie.jpg', 50, 9]],
    ['jade nickol', ['artist-jade-nickol.jpg', 50, 50]],
    ['james hinds band', ['artist-james-hinds-band.jpg', 50, 20]],
    ['jason elmore', ['artist-jason-elmore.webp', 50, 50]],
    ['jordan whitmore', ['artist-jordan-whitmore.webp', 50, 10]],
    ['mad world', ['artist-mad-world.webp', 50, 50, 'wide']],
    ['michael king band', ['artist-michael-king-band.jpg', 50, 20]],
    ['trinity river ramblers', ['artist-trinity-river-ramblers.webp', 50, 72, 'wide']],
    ['zoe cimino band', ['calendar-zoe-cimino-band.webp', 50, 5]],
    ['shaken not stirred', ['calendar-shaken-not-stirred.jpg', 50, 50]],
    ['honkytwang', ['calendar-honkytwang.jpg', 50, 0]],
    ['texas flood', ['texas-flood-enhanced-artwork.webp', 50, 95, 'wide']],
    // Photographs in the restaurant's own event listings.
    ['david carr jr', ['calendar-david-carr-jr.jpg', 50, 4]],
    ['zuriel merek', ['calendar-5804.avif', 50, 14]],
    ['jet poets', ['calendar-5805.jpg', 50, 33, 'wide']],
    ['the brad thompson band', ['calendar-5807.webp', 50, 1]],
    ['jerry don branch', ['calendar-5812.jpeg', 50, 4]],
    ['cherry bomb', ['cherry-bomb-stage-lights.png', 50, 50, 'wide']],
  ]);

  const photoAliases = new Map([
    ['jackie don loe band', 'jackie don loe'],
    ['cherry bomb texas', 'cherry bomb']
  ]);
  const reviewedPhotos = [...new Set([...photos.values()].map(([file]) => 'assets/' + file))];

  // Shared with the scheduled preview. Use exact artist names and confirmed
  // aliases so separate acts on a joint bill never inherit each other's photo.
  function photoFor(name) {
    const normalized = key(name).normalize('NFD').replace(/[\u0300-\u036f.]/g, '');
    const canonical = photoAliases.get(normalized) || key(byName.get(normalized)?.name || normalized).replace(/\./g, '');
    const asset = photos.get(canonical);
    if (!asset) return null;
    const [file, x, y, frame = 'standard'] = asset;
    return {file: 'assets/' + file, position: x + '% ' + y + '%', frame};
  }

  function webLink(value) {
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' && !url.username && !url.password) return url;
    } catch { /* No usable artist page was supplied. */ }
    return null;
  }

  // Match the destination, so videos, artist profiles, and new editor links use
  // the same local artwork. Never infer a platform from unrelated URL text.
  const platforms = [
    ['Instagram', 'social-instagram.svg', 'instagram.com'],
    ['Facebook', 'social-facebook.svg', 'facebook.com', 'fb.com'],
    ['YouTube', 'platforms/youtube.png', 'youtube.com', 'youtu.be'],
    ['Spotify', 'platforms/spotify.svg', 'spotify.com'],
    ['Apple Music', 'platforms/apple-music.png', 'music.apple.com'],
    ['Apple Podcasts', 'platforms/apple-podcasts.jpg', 'podcasts.apple.com'],
    ['TikTok', 'platforms/tiktok.jpg', 'tiktok.com'],
    ['X', 'platforms/x.jpg', 'x.com', 'twitter.com'],
    ['Linktree', 'platforms/linktree.png', 'linktr.ee'],
    ['Bandsintown', 'platforms/bandsintown.svg', 'bandsintown.com'],
    ['Bandcamp', 'platforms/bandcamp.png', 'bandcamp.com'],
    ['ReverbNation', 'platforms/reverbnation.svg', 'reverbnation.com'],
    ['GigSalad', 'platforms/gigsalad.svg', 'gigsalad.com'],
    ['EVA', 'platforms/eva.svg', 'bookwitheva.com']
  ];

  function platformFor(url) {
    if (!url) return null;
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    if (host === 'spinitron.com' && url.pathname.startsWith('/KNON-NOW/')) {
      return ['KNON NOW', 'platforms/knon.png'];
    }
    return platforms.find(([, , ...hosts]) =>
      hosts.some(domain => host === domain || host.endsWith('.' + domain)));
  }

  // Keep one-off links specific to the documented set, even after a lineup
  // change. A calendar containing several shows is labelled as a calendar.
  const dates = [
    ['2027-01-02', '21:00', 'The Alternatives', 'Band calendar', 'https://thealternativestribute.com/#7f490aba-546e-43bc-95ce-b3f32b7a8d27'],
    ['2027-01-04', '19:00', 'Zuriel Merek', 'Tour dates', 'https://zurielmerek.com/tour'],
    ['2027-01-04', '19:00', 'Zuriel Merek', 'Apple Music', 'https://music.apple.com/us/concerts/ce.92f34367-e032-4a48-9c6b-6060ec03ac4b'],
    ['2027-01-07', '20:00', 'The Brad Thompson Band', 'Band calendar', 'https://bradthompson.com/shows/'],
    ['2027-01-08', '21:00', 'Chicago Tribute Authority', 'Band calendar', 'https://chicagotributeband.com/#:~:text=01%2F08%2F2027'],
    ['2027-01-10', '19:00', 'Jerry Don Branch', 'Artist calendar', 'https://jdb-music.com/',
      'Jerry Don Branch’s calendar says 7:15 pm. Tolbert’s lists 7 pm. Call to confirm the start time.']
  ];

  function destination(value) {
    const url = webLink(value);
    if (!url) return value;
    url.hostname = url.hostname.replace(/^www\./, '');
    for (const k of [...url.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|si$)/i.test(k)) url.searchParams.delete(k);
    }
    url.searchParams.sort();
    if (!url.hash.startsWith('#show/')) url.hash = '';
    return url.href.replace(/\/$/, '');
  }

  function showLinks(event, rows) {
    const sameSet = (date,time,name) => date === event.date && time === event.time && key(name) === key(event.name);
    const links = dates.filter(([d,t,n])=>sameSet(d,t,n)).map(row=>row.slice(3));
    const matches = rows.filter(r=>r && sameSet(r.date,r.time,r.name));
    if (matches.length === 1) {
      const {grl,local} = matches[0];
      if (typeof grl === 'string' && /^[-a-zA-Z0-9_]{1,124}$/.test(grl)) {
        links.push(['Grapevine Rocks Live', 'https://cmcnosky.github.io/grapevine-rocks-live/#show/'+grl]);
      }
      if (typeof local === 'string' && /^[a-z0-9-]{1,180}$/.test(local)
        && local.endsWith('-'+event.date+'-tolbert-s-restaurant-chili-parlor')) {
        links.push(['Fort Worth Live Music', 'https://fortworthlivemusic.com/events/'+local+'/']);
      }
    }
    return links;
  }

  function profilesFor(name, suppliedUrl) {
    const exact = byName.get(key(name));
    const parts = exact ? [exact] : String(name || '').split(/\s+\+\s+|\s+(?:with|feat\.?|featuring)\s+/i)
      .map(part => byName.get(key(part))).filter(Boolean);
    const found = [...new Set(parts)];
    const supplied = webLink(suppliedUrl);
    if (!supplied) return found;
    const canonical = destination;
    if (found.some(artist => ['watch','links','booking','contact','project'].some(group =>
      artist[group]?.some(([,href]) => canonical(href) === canonical(supplied.href))))) return found;

    // An editor can supply a new artist page without losing existing videos or contacts.
    const label = platformFor(supplied)?.[0] || 'Website';
    const link = [label, supplied.href];
    if (exact) return [{...exact, links:[link, ...(exact.links || []).filter(([item]) => item !== label)]}];
    return [{name, links:[link]}, ...found];
  }

  function render(name, suppliedUrl, escape, {listings = [], reserved = []} = {}) {
    const profiles = profilesFor(name, suppliedUrl);
    const seen = new Set(reserved.filter(Boolean).map(destination));

    const link = ([label, href], type, context) => {
      const external = webLink(href);
      const protocol = href.split(':')[0];
      if (!external && !/^(?:mailto:[^?\s]+@[^?\s]+|(?:tel|sms):\+\d{10,15})$/.test(href)) return '';
      const id = destination(href);
      if (seen.has(id)) return '';
      seen.add(id);
      const platform = platformFor(external);
      const action = ({tel:'Call ',sms:'',mailto:'Email '})[protocol] || '';
      const hint = platform && !label.includes(platform[0]) ? ' on ' + platform[0] : '';
      const title = action + label + hint + ' — ' + context;
      const compact = platform && label === platform[0] && (type === 'links' || type === 'project');
      const icon = platform
        ? `<img class="platform-mark" src="assets/${platform[1]}" alt="" width="36" height="36">` : '';
      const mark = platform ? ` data-platform="${platform[0]}" title="${escape(title)}"` : '';
      const caption = `<span${compact ? ' class="platform-caption"' : ''}>${escape(label)}</span>`;
      return `<a class="performer-link${compact ? ' platform-only' : ''}" href="${escape(href)}" aria-label="${escape(title)}"${mark}${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${icon}${caption}</a>`;
    };
    const entries = listings.map(item=>link(item, 'show', name)).join('');
    const notice = listings.find(item=>item[2])?.[2];
    const references = entries ? `<nav class="show-references" aria-label="Listings for ${escape(name)}"><strong>For this show</strong><div>${entries}</div></nav>` : '';
    const profile = artist => {
      const groups = {watch:'Watch', links:'Links', project:artist.projectName, booking:'Booking', contact:'KNON email'};
      const website = artist.links?.find(([label]) => label === 'Website');
      const rows = Object.entries(groups).map(([type, heading]) => {
        const context = type === 'project' ? heading : artist.name;
        const links = artist[type]?.filter(item => item !== website).map(item => link(item, type, context)).join('');
        if (!links) return '';
        return `<div class="performer-row performer-${type}"><dt>${escape(heading)}</dt><dd>${links}</dd></div>`;
      }).join('');
      const site = website ? link(website, 'website', artist.name) : '';
      if (!site && !rows) return '';
      return `<section class="performer-profile" aria-label="${escape(artist.name)}">
        <div class="performer-heading"><h4>${escape(artist.name)}</h4>${site}</div>
        ${rows ? `<dl>${rows}</dl>` : ''}
      </section>`;
    };
    const artistHtml = profiles.map(profile).join('');
    const warning = notice ? `<p class="set-time-note">${escape(notice)}</p>` : '';
    return references || artistHtml || warning ? `<div class="performer-list">${references}${warning}${artistHtml}</div>` : '';
  }

  return {profilesFor, render, photoFor, reviewedPhotos, showLinks, destination};
})();
if (typeof window !== 'undefined') window.Performers = Performers;
if (typeof module !== 'undefined' && module.exports) module.exports = Performers;
