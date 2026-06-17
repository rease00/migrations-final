# V-Flow AI — Test Plan

## Payment Tests (Razorpay Test Mode)

### Domestic (Indian) Payments
1. [ ] Create Razorpay order API → returns order_id
2. [ ] Open Razorpay checkout modal
3. [ ] Pay with UPI → webhook fires → VF credited
4. [ ] Pay with Indian credit card → webhook fires → VF credited
5. [ ] Pay with debit card → webhook fires → VF credited
6. [ ] Pay with netbanking → webhook fires → VF credited
7. [ ] Cancel payment → no charge, no VF credit

### International Payments
8. [ ] Pay with international Visa card → payment succeeds
9. [ ] Pay with international Mastercard → payment succeeds
10. [ ] Pay with Amex → payment succeeds

### KYC & Watermark
11. [ ] After payment → kyc_status changes to 'verified' in DB
12. [ ] After payment → download audio → no watermark/brand tone
13. [ ] Free user → download audio → watermark/brand tone present

### Voice Cloning
14. [ ] Unverified user → voice cloning → blocked
15. [ ] Verified user → voice cloning → works
16. [ ] Verified user + consent → clone succeeds
17. [ ] Consent withdrawn → cloning stops

### Receipts & Emails
18. [ ] After payment → receipt stored in R2
19. [ ] After payment → confirmation email sent
20. [ ] After payment → invoice accessible in account page

### Launcher Offer
21. [ ] One-time purchase → correct VF credited (50,000)
22. [ ] No auto-renewal → subscription not created
23. [ ] 30-day expiry → check logic works
