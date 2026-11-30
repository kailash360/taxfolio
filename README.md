# TaxFolio

Know your gains before you sell. A local-first capital gains tracker for Indian retail investors.

## Features (vertical slice)

- CSV / Excel import with column mapping
- FIFO lot reconstruction
- STCG / LTCG classification (latest listed-equity rules)
- FY overview with ₹1.25L exemption headroom
- Portfolio lots + consolidated transactions
- IndexedDB persistence, JSON backup / restore

All processing runs in the browser. No backend.

## Develop

```bash
npm install
npm run dev
npm test
npm run build
```

Sample template: `public/templates/taxfolio-transactions.csv`
