@startuml(id=receipt) review
uml 1.5
title Request
class "Collection request" as Item {
  reference : String
}
class "Dispatch desk" as Desk
Desk -- Item : received
newpage
title Decision
class "Archive decision" as Item {
  reason : String
}
@enduml
