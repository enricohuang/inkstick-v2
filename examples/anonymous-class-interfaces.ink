@startuml
left to right direction
package North {
  class "Parcel gate" as Gate
  Reader ()- Gate : scan label
  Gate --() Receipt : confirm handoff
}
@enduml
