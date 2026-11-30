@startuml
participant "Dispatch desk" as Dispatch
participant Courier
Dispatch -> Courier: Scan parcel
note right of Courier
  Manifest
  {{
    skinparam BackgroundColor transparent
    class Parcel {
      trackingId : String
    }
  }}
end note
Courier --> Dispatch: Accepted\n{{\nclass Receipt\n}}
@enduml
