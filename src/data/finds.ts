// The external links on /finds and in the finds feed; internal find pages are the `finds`
// content collection.
import type { SupportedLocale } from '../locales/config.ts'

/**
 * The language every title and description below is written in. Pages and
 * feeds in other locales mark them with it rather than with the reader's.
 */
export const externalFindsLang: SupportedLocale = 'en'

export interface FindItem {
  id: string
  url: string
  title: string
  desc?: string
  date?: string // YYYY-MM-DD
}

export const finds: FindItem[] = [
  {
    id: 'hinoki',
    url: 'https://hinoki.security/',
    title: 'Hinoki',
    desc: 'A specialized AI model for offensive cybersecurity and penetration testing',
    date: '2027-01-02',
  },
  {
    id: 'cloudflare-security-audit-skill',
    url: 'https://github.com/cloudflare/security-audit-skill',
    title: 'Cloudflare Security Audit Skill',
    desc: 'Multi-agent codebase reviews with independently checked findings and remediation recommendations',
    date: '2027-01-02',
  },
  {
    id: 'putting-ideas-into-words',
    url: 'https://paulgraham.com/words.html',
    title: 'Putting Ideas into Words',
    desc: 'Writing reveals how little you actually understand a subject and helps you develop new ideas in the process',
    date: '2027-01-01',
  },
  {
    id: 'geoguessr',
    url: 'https://www.geoguessr.com/',
    title: 'GeoGuessr',
    desc: 'Guess your location from random Google Street View panoramas',
    date: '2026-11-23',
  },
  {
    id: 'ai-supply-chain-canaries',
    url: 'https://www.dragos.com/blog/ai-supply-chain-security-canary-tokens',
    title: 'Three breaches, endless leaks: Your AI supply chain needs canaries',
    desc: 'Planted AWS keys and URLs exposed attacker activity, unauthorized reseller logging, and ignored Zero Data Retention settings',
    date: '2026-11-20',
  },
  {
    id: 'yale-little-histories',
    url: 'https://yalebooks.co.uk/little-histories/',
    title: 'Yale Little Histories',
    desc: 'Illustrated books tracing how different subjects developed, each told across 40 short chapters',
    date: '2026-11-11',
  },
  {
    id: 'oxford-very-short-introductions',
    url: 'https://academic.oup.com/very-short-introductions',
    title: 'Oxford Very Short Introductions',
    desc: 'Focused primers on the central concepts, theories, and debates within individual fields of study',
    date: '2026-11-11',
  },
  {
    id: 'penguin-great-ideas',
    url: 'https://www.penguin.co.uk/series/PEN02/penguin-great-ideas',
    title: 'Penguin Great Ideas',
    desc: 'Original writings by influential philosophers, writers, and political thinkers (though some are best skipped)',
    date: '2026-11-11',
  },
  {
    id: 'holding-up-the-internet',
    url: 'https://sheets.works/data-viz/holding-up-the-internet',
    title: '⭐️ The people holding up the internet',
    desc: 'A data-driven investigation into how essential open-source software depends on a handful of underfunded maintainers',
  },
  {
    id: 'ai-safety-is-not-a-corporate-plot',
    url: 'https://www.astralcodexten.com/p/ai-safety-is-not-a-corporate-plot',
    title: '⭐️ AI Safety Is Not A Corporate Plot',
    desc: 'Why warnings about AI risks from researchers and lab leaders are genuine — plus a sharp debate in the comments',
  },
  {
    id: 'artcraft-apps',
    url: 'https://getartcraft.com/apps',
    title: 'ArtCraft Apps',
    desc: 'An ambitious project building native open-source alternatives to Photoshop, Illustrator, CAD, and Office — early in development',
  },
  {
    id: 'mona-ascii-cat-lore',
    url: 'https://nonexistentfandomsfandom.neocities.org/AAcats/mona',
    title: 'Mona — ASCII cat lore',
    desc: '2channel origins, variants, and family tree',
  },
  {
    id: 'making-of-naturalists-library',
    url: 'https://c82.net/blog/making-of-naturalists-library',
    title: 'Making of The Naturalist’s Library',
    desc: 'Behind the scenes of restoring over 1,300 Victorian animal engravings to rebuild a 40-volume natural history encyclopedia online',
  },
  {
    id: 'public-domain-review',
    url: 'https://publicdomainreview.org/',
    title: 'The Public Domain Review',
    desc: 'Curious and compelling works from the history of art, literature, and ideas',
  },
  {
    id: 'cloudflare-drop',
    url: 'https://www.cloudflare.com/drop/',
    title: 'Cloudflare Drop',
  },
  {
    id: 'llm-shoggoth-meme',
    url: 'https://www.lesswrong.com/posts/nhb8AyEcQGjQetgi5/the-llm-shoggoth-meme-is-weirder-than-you-think',
    title: 'The LLM shoggoth meme is weirder than you think',
    desc: '“In 1931, Claude Mythos visited Lovecraft in a dream”',
  },
  {
    id: 'mitochondria-visualization',
    url: 'https://media.cellsignal.com/www/html/science/landscapes/mitochondria/mitochondria.html',
    title: 'Visualizing mitochondria and cellular components',
    desc: 'A richly detailed cellular landscape with clickable proteins, structures, and molecular pathways',
  },
  {
    id: 'knowledge-collapse',
    url: 'https://bostonreview.net/articles/knowledge-collapse/',
    title: '⭐️ Knowledge Collapse',
    desc: 'AI companies are racing to mechanize mathematics. Where does that leave human understanding?',
  },
  {
    id: 'anthropic-economic-index',
    url: 'https://www.anthropic.com/economic-index',
    title: 'Anthropic Economic Index',
    desc: 'Empirical data on how Claude is used across countries, professions, and real-world work tasks',
  },
  {
    id: '1000-players-simulate-civilization',
    url: 'https://youtu.be/ef568d0CrRY',
    title: '1000 Players Simulate Civilization: Rich & Poor',
    desc: 'A permadeath Minecraft experiment where resource inequality across two biomes spirals from peaceful empire-building into espionage and war',
  },
  {
    id: 'internet-hall-of-fame',
    url: 'https://www.internethalloffame.org/',
    title: 'Internet Hall of Fame',
    desc: 'Profiles of the pioneers who built the networks, protocols, and communities behind the modern web',
  },
  {
    id: 'cloudhiker',
    url: 'https://cloudhiker.net/',
    title: 'Cloudhiker',
    desc: 'A way to stumble through strange, useful, and memorable websites',
  },
  {
    id: 'history-of-philosophy',
    url: 'https://www.denizcemonduygu.com/portfolio/the-history-of-philosophy/',
    title: '⭐️ History of Philosophy',
    desc: 'A visual map of Western thought tracing how key arguments and thinkers support or refute one another',
  },
  {
    id: 'scale-of-universe',
    url: 'https://scaleofuniverse.com/',
    title: 'Interactive scale of everything',
  },
  {
    id: 'apollo-journals',
    url: 'https://www.apollojournals.org/',
    title: 'Apollo Journals',
    desc: 'Minute-by-minute crew transcripts, technical commentary, and archival photography from the Moon landings',
  },
  {
    id: 'figure-03',
    url: 'https://youtu.be/Eu5mYMavctM',
    title: 'Introducing Figure 03',
    desc: 'A glossy, slightly uncanny reveal of a third-generation humanoid robot built for household tasks',
  },
  {
    id: 'hubble-observing',
    url: 'https://spacetelescopelive.org/hubble',
    title: 'What is Hubble observing?',
  },
  {
    id: 'nasa-image-and-video-library',
    url: 'https://images.nasa.gov',
    title: '⭐️ NASA Image and Video Library',
    desc: 'Photos, footage, and audio from decades of space exploration',
  },
  {
    id: 'nasa-eyes',
    url: 'https://science.nasa.gov/eyes/',
    title: 'NASA’s Eyes',
    desc: 'Real-time 3D simulations of the solar system, active spacecraft, and deep-space missions',
  },
  {
    id: 'google-arts-and-culture',
    url: 'https://artsandculture.google.com/',
    title: 'Google Arts & Culture',
    desc: 'Explore museum collections, zoom into brushwork, and tour historical sites online',
  },
  {
    id: 'atlas-obscura',
    url: 'https://www.atlasobscura.com/',
    title: '⭐️ Atlas Obscura',
    desc: 'The definitive guide to the world’s hidden wonders',
  },
  {
    id: 'window-swap',
    url: 'https://www.window-swap.com/',
    title: '⭐️ WindowSwap',
    desc: 'Sights and sounds outside other people’s windows around the world',
  },
  {
    id: 'random-street-view',
    url: 'https://randomstreetview.com/',
    title: 'Random Street View',
    desc: 'A geographic lottery of unfamiliar backroads, neighborhoods, and remote landscapes',
  },
  {
    id: 'radiooooo',
    url: 'https://app.radiooooo.com/',
    title: 'Radiooooo',
    desc: 'A world of music history to explore by country and decade',
  },
  {
    id: 'radio-garden',
    url: 'https://radio.garden',
    title: 'Radio Garden',
    desc: 'Spin the globe to tune into live local broadcasts from thousands of cities and towns',
  },
  {
    id: 'the-true-size-of',
    url: 'https://thetruesize.com/',
    title: 'The True Size Of...',
    desc: 'An interactive map revealing how the Mercator projection distorts geographic scale',
  },
  {
    id: 'old-maps-online',
    url: 'https://www.oldmapsonline.org/',
    title: 'OldMapsOnline',
    desc: 'Cherry-pick a historical map to justify your territorial claims',
  },
  {
    id: 'chatgpt-usage-study',
    url: 'https://openai.com/index/how-people-are-using-chatgpt/',
    title: 'How people are using ChatGPT',
    desc: 'A study of 1.5 million conversations revealing how people use AI for everyday questions and workplace tasks',
  },
  {
    id: 'meshtastic',
    url: 'https://meshtastic.org/',
    title: 'Meshtastic',
    desc: 'Open-source off-grid communication over LoRa mesh',
  },
  {
    id: 'cessna-172-systems',
    url: 'https://youtu.be/DvCv2SuKCE8',
    title: 'Inside a Single-Engine Aircraft',
    desc: 'A detailed 3D animated breakdown of the engine, flight controls, and fuel system inside a Cessna 172',
  },
  {
    id: 'greatest-solved-mysteries',
    url: 'https://www.reddit.com/r/AskReddit/comments/180ywkj/whats_the_greatest_solved_mystery/?show=original',
    title: 'Greatest solved mysteries',
    desc: 'An AskReddit thread of baffling real-world cases that eventually got a definitive explanation',
  },
  {
    id: 'google-trends',
    url: 'https://trends.google.com/trends/',
    title: 'Google Trends',
  },
  {
    id: 'absurd-trolley-problems',
    url: 'https://neal.fun/absurd-trolley-problems/',
    title: '⭐️ Absurd Trolley Problems',
    desc: 'A series of increasingly difficult moral dilemmas, with choices compared against other players',
  },
  {
    id: 'neal-fun',
    url: 'https://neal.fun/',
    title: 'Playful web experiments',
  },
  {
    id: 'russo-ukrainian-war',
    url: 'https://en.wikipedia.org/wiki/Russo-Ukrainian_war_(2022%E2%80%93present)',
    title: 'Russia’s war in Ukraine',
  },
  {
    id: 'meditations-on-moloch',
    url: 'https://www.lesswrong.com/posts/TxcRbCYHaeL59aY7E/meditations-on-moloch',
    title: '⭐️ Meditations on Moloch ⋅ Scott Alexander',
    desc: 'How competition can trap systems into outcomes nobody chose and almost nobody wants — across game theory, markets, evolution, institutions, and AI',
  },
  {
    id: 'humans-guide-to-words',
    url: 'https://www.lesswrong.com/w/a-humans-guide-to-words',
    title: '⭐️ A Human’s Guide to Words',
    desc: 'There’s plenty to criticize about LessWrong, but this essay sequence on language, categories, and clear thinking is one of its best',
  },
  {
    id: 'rgb-colorspace-atlas',
    url: 'https://taubaauerbach.com/view.php?id=286&alt=2945',
    title: 'RGB Colorspace Atlas — Tauba Auerbach',
    desc: 'Three cube-shaped books that turn the digital color spectrum into tangible, page-by-page gradients',
  },
  {
    id: 'wolfram',
    url: 'https://www.wolfram.com/',
    title: 'Wolfram',
    desc: 'Tools for symbolic computation, mathematical modeling, data analysis, and scientific programming',
  },
  {
    id: 'internet-archive',
    url: 'https://archive.org/',
    title: 'Internet Archive',
    desc: 'A digital library of books, films, music, software, and archived web pages',
  },
  {
    id: 'wikiart',
    url: 'https://www.wikiart.org/',
    title: 'WikiArt',
    desc: 'A vast visual encyclopedia of paintings and artworks organized by artist, movement, style, and period',
  },
  {
    id: 'wikipedia-vital-articles',
    url: 'https://en.wikipedia.org/wiki/Wikipedia%3AVital_articles',
    title: 'Wikipedia’s essential topics',
    desc: 'A community-maintained list of the foundational subjects every encyclopedia should cover',
  },
]
