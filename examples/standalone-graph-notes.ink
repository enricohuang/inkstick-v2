@startuml
title Counter procedures
class Request {
  code: String
}
note "Retain the **printed** receipt." as Audit #PaleGreen
note as Window
  Reconcile the intake queue each morning.
  Record any failed dispatch in the log.
end note
@enduml
