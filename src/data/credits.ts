export type Credit = {
  id: string
  /** What it is called where it comes from. */
  name: string
  url: string
  /** Where in the map it is used. */
  use: string
  by: string
  license: string
  licenseUrl: string
}

/** Everything in the map that others made, those who ask for a credit first. The README has the details. */
export const CREDITS: readonly Credit[] = [
  {
    id: 'openstreetmap',
    name: 'OpenStreetMap',
    url: 'https://www.openstreetmap.org/copyright',
    use: 'The map around the campus, to the east and north, with the running track, the petrol station and the 7-Eleven',
    by: '© OpenStreetMap contributors',
    license: 'Open Database License',
    licenseUrl: 'https://opendatacommons.org/licenses/odbl/',
  },
  {
    id: 'open-meteo',
    name: 'Open-Meteo',
    url: 'https://open-meteo.com/',
    use: 'The temperature at the top, and the live weather on the map',
    by: 'Weather data by Open-Meteo.com',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
  {
    id: 'photographs',
    name: 'Payap University photographs',
    url: 'https://commons.wikimedia.org/wiki/File:Payap_University_47.jpg',
    use: 'The 3D models of the Faculty of Law, the library, Graduate and International Studies, and the Office of the President were made after them',
    by: 'Ryomaandres, Wikimedia Commons, nos. 47, 55, 56, 58, 61 and 62',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  {
    id: 'music',
    name: 'Public Domain Lofi',
    url: 'https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/',
    use: 'All five tracks in the music player',
    by: 'HoliznaCC0, Free Music Archive',
    license: 'CC0 1.0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  },
  {
    id: 'zen-maru-gothic',
    name: 'Zen Maru Gothic',
    url: 'https://fonts.google.com/specimen/Zen+Maru+Gothic',
    use: 'The lettering of titles and all other text',
    by: 'The Zen Maru Gothic Project Authors',
    license: 'Open Font License',
    licenseUrl: 'https://openfontlicense.org/',
  },
  {
    id: 'mitr',
    name: 'Mitr',
    url: 'https://github.com/cadsondemak/mitr',
    use: 'The names on buildings and the book on the desk',
    by: 'The Mitr Project Authors',
    license: 'Open Font License',
    licenseUrl: 'https://openfontlicense.org/',
  },
  {
    id: 'anuphan',
    name: 'Anuphan',
    url: 'https://github.com/cadsondemak/Anuphan',
    use: 'Text in Thai and the names on the 2D map',
    by: 'The Anuphan Project Authors',
    license: 'Open Font License',
    licenseUrl: 'https://openfontlicense.org/',
  },
  {
    id: 'tabler',
    name: 'Tabler Icons',
    url: 'https://tabler.io/icons',
    use: 'The icons on buttons and markers',
    by: 'Paweł Kuna',
    license: 'MIT',
    licenseUrl: 'https://github.com/tabler/tabler-icons/blob/main/LICENSE',
  },
  {
    id: 'three',
    name: 'three.js',
    url: 'https://threejs.org/',
    use: 'Draws the 3D map',
    by: 'three.js authors',
    license: 'MIT',
    licenseUrl: 'https://github.com/mrdoob/three.js/blob/dev/LICENSE',
  },
]
