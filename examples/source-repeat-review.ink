@startuml
title Reconcile the dispatch record
start
repeat :Load audit entries;
  :Compare the signed totals;
repeat while (Differences remain?) is (review again) not (reconciled) -> Recheck the record;
:Close reconciliation;
stop
@enduml
