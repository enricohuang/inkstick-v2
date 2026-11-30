@startuml
start
group #lightblue "Intake review" {
  :Register the record;
  partition "Verification" {
    :Compare the seal;
  }
}
card "Reserved review" {
}
package "Signed packet" {
  :Archive the receipt;
}
stop
@enduml
