title Verify a returned parcel
partition "Intake desk" #LightBlue {
  (*) --> "Register the parcel" as parcel
  partition "Evidence check" {
    parcel --> "Compare the receipt" as receipt
  }
}
partition "Dispatch desk" {
  receipt --> "Prepare the return" as dispatch
}
partition "Intake desk" {
  dispatch --> "Record the handoff"
}
--> (*)
