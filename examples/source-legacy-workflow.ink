title Recover a shipment receipt
(*) --> "Find the docket" as find
find -->[record found] "Verify the seal" as verify
verify -right-> "Attach the receipt" as attach
attach --> (*)
