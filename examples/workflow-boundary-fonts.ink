@startuml
skinparam PartitionFontColor DarkBlue
skinparam PartitionFontSize 19
skinparam swimlane {
  TitleFontColor DarkGreen
  TitleFontSize 21
}
|Inbound queue|
start
partition "Seal check" {
  :Verify code;
}
|Completed queue|
:File result;
stop
@enduml
