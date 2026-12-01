@startuml
<style>
sequenceDiagram {
  note {
    BackgroundColor #fff3db
    .receipt {
      LineColor #1c626e
      FontSize 20
    }
  }
}
</style>
Desk -> Locker : Request the receipt
hnote over Desk, Locker <<receipt>> #d9eeee : Proof of collection
rnote left of Desk
Record the pickup time
endrnote
@enduml
