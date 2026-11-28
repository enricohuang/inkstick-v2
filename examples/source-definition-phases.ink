@startdef(id=REVIEW)
!$operation ?= "Prepared"
!log Prepared the review definition
Analyst -> Desk : $operation for $recipient
@enddef
@startuml(id=HANDOFF) handoff
!$operation = "Caller"
!$recipient = "South office"
!includedef review
Desk --> Analyst : Still $operation
@enduml
