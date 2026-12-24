# Olist marketing-funnel lead-scoring feasibility

Source under review: the public Olist Marketing Funnel dataset on Kaggle. It is a benchmark for a different conversion setting, not a customer model and not UI demo data.

## Question and label

The proposed prediction task is: at first contact, will a marketing-qualified lead convert within 90 days? Build that label only after a reproducible audit confirms all of the following:

1. A stable lead key joins first-contact records to closed-deal records without unexplained duplicates or low coverage.
2. First-contact and actual won dates are present, parseable, and use a consistent time basis.
3. The extract has at least 90 days of complete observation after each eligible first-contact date.
4. Leads with no observed win can be separated into fully observed non-conversions and right-censored or unknown cohorts.

If any condition fails, do not train and do not turn an absent win into a loss.

## Reproducible audit

1. Save dataset version, download date, file hashes, column list, row counts, and all join diagnostics.
2. Profile missingness, duplicate keys, first-contact range, won-date range, join rate, and the number of 90-day-complete eligible leads.
3. Split eligible rows chronologically into train, validation, and final test periods. Do not random-split time-dependent lead data.
4. Restrict features to information available at first contact. Exclude identifiers, outcome-time fields, closed-deal-only fields, and any future activity.
5. Fit a majority/base-rate baseline, an allowed-channel baseline when origin is available before contact, and a regularized logistic-regression model.
6. Report precision, recall, prevalence, a calibration curve or calibration error, and confidence intervals where sample size supports them. Do not claim an 85% result without this held-out evaluation.
7. Document feature definitions, exclusions, cohort rules, leakage checks, and a human review of false positives/negatives before considering deployment.

The current application does not load this dataset or train a probability model. Maven B2B data remains a fictional dashboard demonstration only.
