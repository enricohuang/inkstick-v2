@startdef(id=REVIEW) review-definition
!$result = "Prepared"
!log $result
class Reviewer
@enddef

@startuml(id=board) review-board
Intake -> Review : Review requested
@enduml
