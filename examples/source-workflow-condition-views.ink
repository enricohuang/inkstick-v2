title Inspect and release a shipment
skinparam conditionStyle diamond
skinparam ConditionEndStyle hline
start
:Receive the shipment;
if (Is the seal intact?) then (verified)
  :Record the seal number;
else (review)
  :Report the discrepancy;
endif
:Archive the inspection;
stop
