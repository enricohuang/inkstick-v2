title Validate a parcel return
<style>
fork {
  BackgroundColor LightBlue
}
join {
  BackgroundColor PaleGreen
}
</style>
state Gate <<fork>>
state Complete <<join>>
state "Inspect the seal" as Inspect
state "Verify the receipt" as Verify
[*] --> Gate
Gate --> Inspect
Gate --> Verify
Inspect --> Complete
Verify --> Complete
Complete --> [*]
