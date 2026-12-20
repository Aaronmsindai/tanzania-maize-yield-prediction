# Agricultural data integrations

AgriCredit Pro keeps weather, climate, rainfall, temperature, and external agricultural statistics behind a provider-independent catalogue.

## Current state

`agricultural_context_sources` contains three sources, all `UNCONFIGURED`:

- Weather observations
- Climate records
- External agricultural statistics

No observations are stored. The application shows the unconfigured state instead of invented values.

## Configuration required later

A later operator must choose a documented source, such as a national meteorological service or a published agricultural statistics provider, and supply credentials through the server environment. Credentials must not be placed in the web or mobile client.

Observations can be recorded only by a platform administrator, and only when the source status is `ACTIVE`. The recording function is `record_agricultural_context_observation`.

## Separation from the yield model

External observations, farmer-reported yields, and the experimental high-yield classifier are separate. None of them is a repayment probability, and none of them approves a loan.
