import { useState } from 'react';
import { Badge, Empty, Icon, Metric, Panel, number } from '../components/ui';
import { shopItems } from '../data/commerce-sample';

export function ShopStats() {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('purchases');
  const items = shopItems
    .filter((item) => `${item.name} ${item.id}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) =>
      sort === 'name'
        ? a.name.localeCompare(b.name)
        : sort === 'buyers'
          ? b.buyers - a.buyers
          : b.purchases - a.purchases,
    );
  const purchases = shopItems.reduce((sum, item) => sum + item.purchases, 0);
  const spent = shopItems.reduce((sum, item) => sum + item.robux, 0);
  return (
    <section className="shop-stats" aria-label="Shop item statistics">
      <div className="analysis-section-heading">
        <div>
          <Badge>EXAMPLE · SHOP ITEMS</Badge>
          <h2>Your shop, item by item.</h2>
          <p>Fictional last 7 days · example catalog and recorded purchases</p>
        </div>
      </div>
      <div className="metric-grid three">
        <Metric
          label="Recorded purchases"
          value={number(purchases)}
          detail="All example items · repeat purchases included"
          icon="activity"
        />
        <Metric
          label="Recorded Robux spent"
          value={`${number(spent)} R$`}
          detail="Gross recorded spend · not settled earnings"
          icon="activity"
        />
        <Metric
          label="Shop items"
          value={number(shopItems.length)}
          detail="Includes items with no recorded purchases"
          icon="journey"
        />
      </div>
      <Panel
        title="Shop items"
        subtitle="See what you sell and how many players bought each item."
        action={<Badge>EXAMPLE</Badge>}
      >
        <div className="table-toolbar">
          <label className="search-field">
            <Icon name="search" size={16} />
            <input
              aria-label="Search shop items"
              placeholder="Search item name or ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <label className="shop-sort">
            Sort by
            <select
              aria-label="Sort shop items"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="purchases">Purchases</option>
              <option value="buyers">Unique buyers</option>
              <option value="name">Item name</option>
            </select>
          </label>
        </div>
        <div className="analysis-table-scroll">
          <table className="analysis-table shop-table">
            <caption className="sr-only">Fictional shop item statistics, last 7 days</caption>
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">Type</th>
                <th scope="col">Purchases</th>
                <th scope="col">Unique buyers</th>
                <th scope="col">Recorded Robux spent</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <th scope="row">
                    <strong>{item.name}</strong>
                    <small>Example ID · {item.id}</small>
                  </th>
                  <td>{item.type}</td>
                  <td>{number(item.purchases)}</td>
                  <td>{number(item.buyers)}</td>
                  <td>{number(item.robux)} R$</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!items.length && (
          <Empty title="No matching shop items.">Try another item name or ID.</Empty>
        )}
        <div className="panel-footnote">
          Purchases count transactions; unique buyers count each player once per item in this
          period. A player can buy several items, so buyer counts across rows can overlap. Search
          filters the table; summary totals cover the full catalog.
        </div>
      </Panel>
      <p className="shop-coverage">
        Example only. Catalog and purchase collection still need integration. A live report will
        show collection coverage; items without reliable purchase history will be marked unknown.
      </p>
    </section>
  );
}
