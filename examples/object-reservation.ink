diagram object
object "acct42 : Pickup account" as account {
  customerId = 42
}
object "r17 : Parcel reservation" as reservation {
  code = 6421
}
account - reservation
