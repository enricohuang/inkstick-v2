@startuml
class Procedure
interface Reviewed
class Intake extends Procedure implements Reviewed
package Intake {
  class Manifest
}
object Archive
map Desk {
  assignment *-> Archive
}
package Desk {
  class Receipt
}
@enduml
