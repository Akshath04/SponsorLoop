# Evaluator walkthrough (about 6 minutes)

The same steps are in the app under **Demo walkthrough**. Start with **Reset scenario**. All Techfest records are simulated.

1. **Performance.** Base target ₹1.20Cr. Signed ₹1.26Cr, received ₹55.75L, projection ₹1.11Cr, gap ₹9L.
2. **Open the deal.** In Sponsor Pipeline search `Nimbus Forge`: signed ₹10L, one ₹10L instalment due 15 Dec 2026, invoice sent, no receipt.
3. **Split the payment.** *Edit schedule* → instalment 1 `500000`; *Add instalment* `500000` due 20 Jan 2027 → *Save schedule*.
4. **Check the effect.** Projection ₹1.11Cr → ₹1.06Cr (exactly −₹5L). Signed stays ₹1.26Cr and received ₹55.75L. Refresh: it persists.
5. **Ask:** "Why did the opening-day forecast drop?" Expect the sponsor, before and after schedules, and the ₹5L difference. Open **Data used** to check.
6. **Follow up:** "What should we do?" Expect a task preview, and a note that earlier payment needs the sponsor's agreement. Nothing is saved yet.
7. **Confirm.** The task appears on the sponsor and in Execution, and in Today under **Tasks due** if due within 14 days; it survives a refresh.
8. **Ask:** "Did Nimbus Forge Technologies pay the ₹5L?" Expect: no receipt has been recorded.
9. **Switch to CampusFest** and ask: "How much sponsorship cash had been received by opening day?" Expect: receipt data unavailable. Then ask something it can answer: "How many confirmed cash partnerships were there, and what were they worth?" (20, ₹20L).

## Ways to try to break it

- Post a ₹20L receipt on the ₹10L deal (rejected: overpayment).
- Make instalments total ₹9L on a ₹10L contract (rejected).
- Complete a collection task and confirm that no money changes.
- Allocate 4 heads to one initiative (saved, with a capacity warning).
- Move the CampusFest as-of date to 15 Feb 2025 (later outcomes disappear).

Steps 5–9 need a Gemini key on the server. AI wording varies between runs; judge it against the "Data used" results.
