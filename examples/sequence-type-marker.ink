sequence
title Dispatch review
boundary "Dispatch desk" as Desk
control "Inventory check" as Review
Desk -> Review: Verify the stock card

newpage Review complete
Review --> Desk: Stock card confirmed
