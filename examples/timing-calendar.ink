@startuml
title Pump seal observation week
concise "Inspection log" as inspection
robust "Seal condition" as seal
use date format "EEE yyyy-MM-dd"
manual time-axis
@2024/02/27
inspection is Scheduled
seal is Dry
@2024/02/29 as :inspection
inspection is Checked
seal is Observed
inspection@2024/02/29 -> seal@2024/03/01 : Record finding
@2024/03/01
seal is Dry
@2024/03/04
inspection is Closed
@enduml
