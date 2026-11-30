@startuml
title Resolve a stock mismatch
skinparam colorArrowSeparationSpace 14
start
repeat
  :Recount the pallet;
repeat while (Quantities differ?) is (retry) not (matched) -[#RoyalBlue,dashed;#Crimson,dotted]-> Audit the count;
-> signed release;
:Release inventory;
stop
@enduml
