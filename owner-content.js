/* Shared content contract for Tolbert's owner workspace and guest website. */
((root) => {
  'use strict';

  const field = (key, label, selector, defaultValue, type = 'text', maxLength = 240, options = {}) => Object.freeze({
    key,
    label,
    selector,
    defaultValue,
    type,
    maxLength,
    group: options.group || options.section || 'Website text',
    ...options
  });
  const image = (key, label, selector, defaultValue, altKey, captionKey = '', options = {}) => Object.freeze({
    key,
    label,
    selector,
    defaultValue,
    altKey,
    captionKey,
    group: 'Website photos',
    ...options
  });

  const fields = Object.freeze([
    field('home.heroHeadline', 'Previous homepage headline', '.hero-copy > h1', 'Live music.\nOn Main Street.', 'textarea', 100, {render: 'lines', maxLines: 2, emphasisLine: 1, section: 'Previous homepage', ownerHidden: true}),
    field('home.heroIntro', 'Previous homepage introduction', '.hero-copy > p', 'Catch a band in downtown Grapevine. Stay for a cold beer and a bowl of Tolbert’s chili.', 'textarea', 240, {section: 'Previous homepage', ownerHidden: true}),
    field('home.menuHeadline', 'Food-section headline', '#menu .section-heading h2', 'Menu', 'textarea', 70, {render: 'lines', maxLines: 2, emphasisLine: 1, section: 'Homepage food'}),
    field('home.menuIntro', 'Food-section introduction', '#menu .heading-aside > p', 'Order Frank’s chili by the cup, bowl or Super Bowl. North of the Border comes with pinto beans.', 'textarea', 300, {section: 'Homepage food'}),
    field('home.musicHeadline', 'Music-section headline', '#music .section-heading h2', 'Live music', 'textarea', 70, {render: 'lines', maxLines: 2, emphasisLine: 1, section: 'Homepage music'}),
    field('home.musicIntro', 'Music-section introduction', '#music .heading-aside > p', '', 'textarea', 300, {section: 'Homepage music'}),
    field('home.visitEyebrow', 'Visit-section label', '#visit .visit-copy > .eyebrow', 'MAIN STREET AT FRANKLIN', 'text', 80, {section: 'Visit'}),
    field('home.visitHeadline', 'Visit-section headline', '#visit .visit-copy > h2', 'Hours & location', 'textarea', 70, {render: 'lines', maxLines: 2, emphasisLine: 1, section: 'Visit'}),
    field('home.storyEyebrow', 'Story-section label', '#story .story-copy > .eyebrow', 'EST. 1976', 'text', 80, {section: 'Story'}),
    field('home.storyHeadline', 'Story-section headline', '#story .story-copy > h2', 'The Tolbert family', 'textarea', 120, {render: 'lines', maxLines: 3, emphasisLine: 2, section: 'Story'}),
    field('home.storyIntro', 'Story introduction', '#story .story-copy > p:nth-of-type(1)', 'Frank X. Tolbert was a Texas newspaperman. He wrote A Bowl of Red and helped start the Terlingua chili cook-off in 1967.', 'textarea', 500, {section: 'Story'}),
    field('home.storyHistory', 'Story history', '#story .story-copy > p:nth-of-type(2)', 'Frank and his son opened the first Tolbert’s in Dallas in 1976.', 'textarea', 500, {section: 'Story'}),
    field('home.storyClosing', 'Story closing', '#story .story-copy > p:nth-of-type(3)', 'Frank’s daughter Kathleen and her husband, Paul Ryan, opened the Grapevine restaurant in 2006.', 'textarea', 300, {section: 'Story'}),
    field('home.privateEventEyebrow', 'Groups-and-events label', '#groups .gather-content > .eyebrow', '', 'text', 100, {section: 'Groups and events'}),
    field('home.privateEventHeadline', 'Groups-and-events headline', '#groups .gather-content > h2', 'Groups & events', 'textarea', 80, {render: 'lines', maxLines: 2, emphasisLine: 1, section: 'Groups and events'}),
    field('home.privateEventIntro', 'Groups-and-events introduction', '#groups .gather-content > p', 'Ask about group tables, private parties, large chili orders or booking a band.', 'textarea', 360, {section: 'Groups and events'}),
    field('home.inquiryIntro', 'Inquiry-dialog introduction', '#inquiry-dialog > p', 'Add your details below. You’ll send the request from your email app.', 'textarea', 360, {section: 'Groups and events'}),
    field('menu.pageEyebrow', 'Menu-page label', '.menu-page-heading .eyebrow', 'TOLBERT’S RESTAURANT & CHILI PARLOR', 'text', 100, {section: 'Menu page'}),
    field('menu.pageHeadline', 'Menu-page headline', '.menu-page-heading h1', 'Menu & prices', 'text', 100, {section: 'Menu page'}),
    field('menu.pageIntro', 'Menu-page introduction', '.menu-page-heading .menu-title-row > div > p', 'Search the full menu by dish or ingredient.', 'textarea', 320, {section: 'Menu page'}),
    field('music.pageEyebrow', 'Music-page label', '.music-page-head > .eyebrow', 'LIVE MUSIC · GRAPEVINE, TEXAS', 'text', 100, {section: 'Music page'}),
    field('music.pageHeadline', 'Music-page headline', '.music-page-head > h1', 'Live music', 'text', 100, {section: 'Music page'}),
    field('music.pageIntro', 'Music-page introduction', '.music-page-head > h1 + p', 'Choose a date or search for a band.', 'textarea', 320, {section: 'Music page'}),
    field('links.contactEmail', 'Contact email', 'a[href^="mailto:tolbertsrestaurant@gmail.com"]', 'tolbertsrestaurant@gmail.com', 'email', 254, {target: 'attribute', attribute: 'href', attributePrefix: 'mailto:', all: true, textSelector: '#visit .visit-links a[href^="mailto:"]', textSuffix: ' ↗', group: 'Links'}),
    field('links.orderOnline', 'Direct ordering link', '[data-order-direct]', 'https://order.online/store/27945', 'url', 1200, {target: 'attribute', attribute: 'href', all: true, allowedProtocols: ['https:'], group: 'Links'}),
    field('links.facebook', 'Facebook link', 'a[href*="facebook.com/tolbertsrestaurant"]', 'https://www.facebook.com/tolbertsrestaurant', 'url', 800, {target: 'attribute', attribute: 'href', all: true, allowedProtocols: ['https:'], group: 'Links'}),
    field('links.instagram', 'Instagram link', 'a[href*="instagram.com/tolbertsrestaurant"]', 'https://www.instagram.com/tolbertsrestaurant/', 'url', 800, {target: 'attribute', attribute: 'href', all: true, allowedProtocols: ['https:'], group: 'Links'}),
    field('links.newsletter', 'Chilihead Club signup link', 'a[href*="constantcontact.com"]', 'https://visitor.r20.constantcontact.com/manage/optin?v=0014Ogu2wnBvl8_ZbMlMzQ9KVX9rpr_smoVitHZKZig-keypGiny6WIeEEgXcEOx1-AiOhKLXw2Q2L0sW0VsGJ6VT7G5BoeQ4qErEvgGW2CZEo%3D', 'url', 1600, {target: 'attribute', attribute: 'href', all: true, allowedProtocols: ['https:'], group: 'Links'}),
    field('home.mainStreetAlt', 'Main Street photograph description', '.sign-print img', 'Tolbert’s red vertical sign against a blue sky, with the Main and Franklin street signs at right and the front windows and railing below the awning', 'textarea', 240, {target: 'alt', section: 'Photographs'}),
    field('home.mainStreetCaptionTop', 'Main Street photograph caption, first line', '.sign-print figcaption span:first-child', 'S. MAIN ST. & E. FRANKLIN ST.', 'text', 80, {section: 'Photographs'}),
    field('home.mainStreetCaptionBottom', 'Main Street photograph caption, second line', '.sign-print figcaption span:last-child', 'GRAPEVINE, TEXAS', 'text', 80, {section: 'Photographs'}),
    field('home.stageAlt', 'Stage photograph description', '.stage-print img', 'Tommy Katona in a black hat, playing electric guitar beneath the Tolbert’s sign with the Texas Flood drummer behind him.', 'textarea', 240, {target: 'alt', section: 'Photographs', ownerHidden: true}),
    field('home.stageCaption', 'Stage photograph caption', '.stage-print figcaption', 'Tommy Katona of Texas Flood.', 'text', 100, {section: 'Photographs', ownerHidden: true}),
    field('home.menuPhotoAlt', 'Food photograph description', '.food-feature img', 'Tolbert’s Bowl of Red topped with melted cheddar, diced onion and a whole green pepper.', 'textarea', 240, {target: 'alt', section: 'Photographs'}),
    field('home.menuPhotoCaption', 'Food photograph caption', '.food-feature .food-tag', 'FRANK X. TOLBERT’S ORIGINAL RECIPE', 'text', 100, {section: 'Photographs'}),
    field('home.storyPhotoAlt', 'Story photograph description', '.story-image img', 'Tolbert family photograph of Frank holding a bowl of chili, with his children behind him', 'textarea', 240, {target: 'alt', section: 'Photographs'}),
    field('home.storyPhotoCaption', 'Story photograph caption', '.story-image .photo-note', '', 'text', 100, {section: 'Photographs'}),
    field('home.privateEventPhotoAlt', 'Groups-and-events photograph description', '#groups > img', 'Tolbert’s dining room with tables, the bar and the live-music stage visible at the back', 'textarea', 240, {target: 'alt', section: 'Photographs'}),
    field('home.socialStageAlt', 'Previous social-strip stage photograph description', '.social-strip > img:first-child', 'Musicians performing on the Tolbert’s stage', 'textarea', 240, {target: 'alt', section: 'Previous homepage', ownerHidden: true}),
    field('home.socialDiningAlt', 'Previous social-strip dining photograph description', '.social-strip > img:last-child', 'The warm dining room at Tolbert’s on Main Street', 'textarea', 240, {target: 'alt', section: 'Previous homepage', ownerHidden: true})
  ]);

  const images = Object.freeze([
    image('home.mainStreetPhoto', 'Main Street photograph', '.sign-print img', 'assets/main-street-daylight-aligned.webp', 'home.mainStreetAlt', 'home.mainStreetCaptionTop'),
    image('home.stagePhoto', 'Stage photograph', '.stage-print img', 'assets/texas-flood-enhanced-artwork.webp', 'home.stageAlt', 'home.stageCaption', {ownerHidden: true}),
    image('home.menuPhoto', 'Food photograph', '.food-feature img', 'assets/bowl-of-red-enhanced.webp', 'home.menuPhotoAlt', 'home.menuPhotoCaption'),
    image('home.storyPhoto', 'Story photograph', '.story-image img', 'assets/tolbert-family.jpg', 'home.storyPhotoAlt', 'home.storyPhotoCaption'),
    image('home.privateEventPhoto', 'Groups-and-events photograph', '#groups > img', 'assets/tolberts-dining-room-stage.jpg', 'home.privateEventPhotoAlt'),
    image('home.socialStagePhoto', 'Previous social-strip stage photograph', '.social-strip > img:first-child', 'assets/stage.webp', 'home.socialStageAlt', '', {ownerHidden: true}),
    image('home.socialDiningPhoto', 'Previous social-strip dining photograph', '.social-strip > img:last-child', 'assets/dining-room.webp', 'home.socialDiningAlt', '', {ownerHidden: true})
  ]);

  const fieldByKey = new Map(fields.map(item => [item.key, item]));
  const imageByKey = new Map(images.map(item => [item.key, item]));
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
  const normalizeLink = (definition, value) => {
    const source = String(value ?? '').trim().slice(0, definition.maxLength);
    try {
      const url = new URL(source);
      if (!definition.allowedProtocols?.includes(url.protocol)) return definition.defaultValue;
      if (url.protocol === 'mailto:') {
        const address = decodeURIComponent(url.pathname).trim();
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) ? `mailto:${address}` : definition.defaultValue;
      }
      return url.href;
    } catch {
      return definition.defaultValue;
    }
  };
  const normalizeText = (definition, value) => {
    if (definition.type === 'url') return normalizeLink(definition, value);
    const source = String(value ?? '').replace(/\r\n?/g, '\n').trim();
    if (definition.type === 'email') return /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i.test(source)
      ? source.slice(0, definition.maxLength)
      : definition.defaultValue;
    return source.slice(0, definition.maxLength);
  };
  const normalizeImageValue = (key, value) => {
    const definition = imageByKey.get(key);
    if (!definition) return '';
    const source = String(value || '');
    if (/^assets\/[a-zA-Z0-9._-]+$/.test(source)) return source;
    if (/^shared:[a-f0-9]{64}\.(?:webp|png|jpg)$/.test(source)) return source;
    if (source.length <= 850000 && /^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/i.test(source)) return source;
    return definition.defaultValue;
  };
  const normalizeContent = value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const result = {};
    fields.forEach(definition => {
      if (own(value, definition.key)) result[definition.key] = normalizeText(definition, value[definition.key]);
    });
    return result;
  };
  const normalizeImages = value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const result = {};
    images.forEach(definition => {
      if (own(value, definition.key)) result[definition.key] = normalizeImageValue(definition.key, value[definition.key]);
    });
    return result;
  };

  const api = Object.freeze({
    fields,
    images,
    fieldKeys: Object.freeze(fields.map(item => item.key)),
    imageKeys: Object.freeze(images.map(item => item.key)),
    defaults: Object.freeze({
      content: Object.freeze(Object.fromEntries(fields.map(item => [item.key, item.defaultValue]))),
      images: Object.freeze(Object.fromEntries(images.map(item => [item.key, item.defaultValue])))
    }),
    getField: key => fieldByKey.get(key) || null,
    getImage: key => imageByKey.get(key) || null,
    normalizeFieldValue: (key, value) => {
      const definition = fieldByKey.get(key);
      return definition ? normalizeText(definition, value) : '';
    },
    normalizeImageValue,
    normalizeContent,
    normalizeImages
  });

  root.OwnerContent = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
