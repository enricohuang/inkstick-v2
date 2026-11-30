@startuml
allowmixing
component Gateway {
  port Intake
}
state Waiting
cloud Archive
class Parcel extends Gateway.Intake implements Waiting, Archive, Gateway
@enduml
