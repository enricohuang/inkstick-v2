@startuml
state Intake {
  state Request <<inputPin>> #aliceblue
  state Review #gold-peachpuff ##[dashed]navy
  state Confirm <<sdlreceive>> #pink
  state Send <<expansionOutput>> #lavender-blue
  Request --> Review : verify
  Review --> Confirm : reserve
  Confirm --> Send : record
}
@enduml
