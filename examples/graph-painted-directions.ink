@startuml
state Waiting
state Review
state Record
Waiting -ri[#navy,dashed,thickness=3]-> Review : select the next receipt
Review <-l[#green]- Record : record the approval
@enduml
