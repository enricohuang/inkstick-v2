@startuml
title Receiving register
entity Counter {
  * sealId : String
  * **required receiving note**
  {static} * record()
  + optionalCopy()
}
enum Status {
-- Review codes --
  * Received
}
Counter -- Status : review status
note right of Counter::sealId
Keep the received seal number.
end note
@enduml
