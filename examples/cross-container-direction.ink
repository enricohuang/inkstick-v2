@startuml
!pragma horizontalLineBetweenDifferentPackageAllowed
package Receiving {
  class Intake
}
package Dispatch {
  class Review
}
Intake -right-> Review : transfer a signed receipt
@enduml
