// Fictional seven-day purchase fixtures shared by Free stats and Pro funnels.
export const offers = {
  starter: {
    name: 'Starter bundle',
    viewed: 2000,
    prompted: 500,
    buyers: 120,
    purchases: 130,
    robux: 26000,
  },
  revive: {
    name: 'Second chance',
    viewed: 1000,
    prompted: 400,
    buyers: 100,
    purchases: 110,
    robux: 16500,
  },
};
export const shopItems = [
  { id: '100001', type: 'Developer product', ...offers.starter },
  { id: '100002', type: 'Developer product', ...offers.revive },
  { id: '100003', name: 'VIP badge', type: 'Pass', buyers: 0, purchases: 0, robux: 0 },
];
