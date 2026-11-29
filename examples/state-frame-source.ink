@startuml
hide empty description
frame "Receipt intake" as intake {
  state "Queued" as queued
  state "Review" as review
  review : entry / Check the outer seal
  review : exit / Record the result
  queued --> review : receipt selected
}
@enduml
