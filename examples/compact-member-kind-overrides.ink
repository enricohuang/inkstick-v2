@startuml
title Dispatch slot checks
object "Weigh station" as Station {
  {field}{method} -accept()
  {method} -manifest
  -weight : Grams
  -flush()
}
hide private fields
@enduml
