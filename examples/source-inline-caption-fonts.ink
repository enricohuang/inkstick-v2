@startuml
skinparam arrow {
  FontColor navy
  FontName Caption Book
  FontSize 23
}
skinparam DefaultFontColor darkgreen
skinparam DefaultFontSize 16
skinparam DefaultFontStyle bold italic
state Draft
state Checking
state Filed
Draft -[node]-> Checking : submit [signed] / open record
Checking --> Filed : approve / close record
@enduml
