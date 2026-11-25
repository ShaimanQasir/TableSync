# Feedback (reviews)

One rating and optional comment per guest.

**Tables** `reviews` (PK `guest_id`) &nbsp;|&nbsp; **Code** `modules/feedback/`

## Endpoint

| Method | Path | Auth |
|--------|------|------|
| POST | `/v1/guest/reviews` | guest (works after the table closes) |

Body (strict): `{ "rating": integer 1..5, "comment"?: string 1..1000 }`. `rating` 0 or 6 is `400`; unknown fields are `400`.

`201` returns `{ rating, comment, createdAt }`.

Rules:
* While the table is **open**, a guest may review only after at least one of **their** payments is confirmed; otherwise `409 CONFLICT`
  ("you can leave a review after your payment is confirmed"). After the table is closed any guest of that session may review.
* A second review by the same guest is `409 CONFLICT` (also protected by the primary key if two requests race).
* The database checks the rating range and comment length too.

## Tested by
`06_billing_payments_receipts.sh` section "Reviews".
