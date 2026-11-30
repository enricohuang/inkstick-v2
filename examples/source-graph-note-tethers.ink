@startuml
class Dispatch
class Receipt
class Return
Dispatch --> Receipt : issues
note "Keep an audit copy." as Audit
Audit .. Receipt
note "Check the request code." as Validate
Validate .. Dispatch
Validate .. Return
@enduml
