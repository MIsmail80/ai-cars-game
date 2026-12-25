// Driver ids and suit ids persist independently of car and track choices.
export const drivers = [
  {
    id: 'anas', name: 'driverAnas',
    suits: [
      { id: 'bolt', color: '#35ceff', image: 'models/drivers/anas-1.webp' },
      { id: 'flame', color: '#ff5339', image: 'models/drivers/anas-2.webp' },
      { id: 'checker', color: '#ffd452', image: 'models/drivers/anas-3.webp' },
    ]
  },
  {
    id: 'maryam', name: 'driverMaryam',
    suits: [
      { id: 'star', color: '#d183ff', image: 'models/drivers/maryam-1.webp' },
      { id: 'wave', color: '#38f4db', image: 'models/drivers/maryam-2.webp' },
      { id: 'wings', color: '#ff5096', image: 'models/drivers/maryam-3.webp' },
    ]
  },
];

export function loadDriver() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem('nrDriver'));
  } catch {
    // Ignore damaged local data.
  }
  const driver = drivers.find(d => d.id === saved?.driver) ?? drivers[0];
  const outfits = {};
  for (const { id, suits } of drivers) {
    outfits[id] = (suits.find(s => s.id === saved?.outfits?.[id]) ?? suits[0]).id;
  }
  return { driver: driver.id, outfits };
}

export function selectedSuit(profile, driverId = profile.driver) {
  const driver = drivers.find(d => d.id === driverId);
  return driver.suits.find(s => s.id === profile.outfits[driverId]);
}
