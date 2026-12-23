# Wireframes

Low-fidelity layouts, drawn before the high-fidelity build. Widths assume a 1440 px laptop.

## App frame
```
+--------------------------------------------------------------------------------+
| [seal] Countersign   Queue  My submissions  Library  Insights    [Persona v]  |
+--------------------------------------------------------------------------------+
|                                                                                |
|                                page content                                    |
```

## 1. Queue (reviewer home)
```
Review queue                                       [+ New submission]
14 open · 3 overdue · 4 due in 24h

[All] [Assigned to me] [Unassigned]   Product v  Channel v  Partner v  Risk v

 Due        Risk   Title                              Product   Channel  Partner      Rnd  Flags  Owner
 --------------------------------------------------------------------------------------------------------
 Overdue 1d HIGH   Spring refi landing page           Mortgage  Web      LendBridge   2    2 B    Priya
 Today      HIGH   0% intro APR balance transfer mail Card      Mail     -            1    1 B    -
 Tomorrow   MED    "Consolidate your debt" email      Loan      Email    -            1    0 · 2W Marcus
 ...
```
Row click opens the submission. Risk chip has a tooltip with the score breakdown.

## 2. Submission (reviewer workspace)
```
< Queue   Spring refi landing page                         HIGH · Due Dec 22 (overdue)
Mortgage · Web · LendBridge (affiliate) · Submitted by Dana · Round 2 of 2

[ v1 ] [ v2 current ]   [x] Show changes since v1

+------------------------------------------------+ +------------------------------+
| CONTENT (16px, generous line height)           | | Findings (3)                 |
|                                                | |  B  Pre-approval claim       |
| Get ~pre-approved~ [prequalified] in minutes.  | |     "Get pre-approved"       |
| Rates as low as ====6.25%==== ...              | |     12 CFR 1026.24(i) ...    |
|                                                | |     [Confirm] [Dismiss..]    |
|                                                | |  W  ...                      |
|                                                | |------------------------------|
|                                                | | Comments (2)                 |
|                                                | |  Required · Priya · v1       |
|                                                | |  "as low as 6.25%" -> state  |
|                                                | |  as APR.  [Resolved in v2]   |
|                                                | |------------------------------|
|                                                | | Decision                     |
|                                                | |  ( ) Approve                 |
|                                                | |  ( ) Approve with conditions |
|                                                | |  ( ) Request changes         |
|                                                | |  ( ) Reject                  |
|                                                | |  [note............]  [Send]  |
+------------------------------------------------+ +------------------------------+
Activity: Dec 21 Dana submitted v2 · Dec 20 Priya requested changes · ...
```
Selecting text in the content opens "Comment on selection".

## 3. New submission (submitter)
```
New submission
+-------------------------------------------+ +--------------------------------+
| Title  [..........................]      | | Pre-check  (live)              |
| Product (Card|Loan|Mortgage)  Channel v  | |  2 blocking · 1 warning        |
| Affiliate partner [none v]               | |                                |
| Requested launch date [....]             | |  B  Payment without APR        |
| Asset link (optional) [.......]          | |     "$289/mo"                  |
|                                           | |     Fix: add APR ...           |
| Copy                                      | |     [Insert disclosure] [Explain]
| [                                        ]| |  ...                           |
| [   textarea, 16px                       ]| |                                |
| [                                        ]| |                                |
| Insert from library v                     | |                                |
|                                           | |                                |
| [Submit for review]  blocked until fixed  | |                                |
+-------------------------------------------+ +--------------------------------+
```

## 4. Insights (lead)
```
Last 30 days
 Median cycle time   Rounds per approval   Approved   Open > SLA
   2.4 days             1.6                  41          3

Top findings by source                  Queue aging
 Rule                    Count  Top source   0-1d ####
 Payment without APR       14   Email team   2-3d ##
 ...                                          4d+  #
```

## 5. Approval record
```
APPROVED  CP-26-0142
Spring refi landing page, version 2
Approved by Priya Raman, Dec 22 2026 · Expires Dec 22 2027
Conditions: ...
[content as approved]
```
