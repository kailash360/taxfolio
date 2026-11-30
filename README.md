# TaxFolio

**Privacy-first capital gains tracking for Indian investors — consolidate broker transactions, reconstruct FIFO lots, and track realised gains and LTCG exemption utilisation.**

Know your gains before you sell. TaxFolio is a browser-based tool for bringing your investment transactions together and understanding your capital gains.

## Features

- CSV / Excel import with column mapping
- FIFO lot reconstruction
- STCG / LTCG classification for listed equity
- Financial-year overview and LTCG exemption headroom
- Portfolio lots and consolidated transactions
- IndexedDB persistence and JSON backup / restore

All processing runs in your browser. No backend and no transaction-data uploads.

## Develop

```bash
npm install
npm run dev
npm test
npm run build
```

Sample template: `public/templates/taxfolio-transactions.csv`
