actor Recipient
rectangle "Parcel locker" as Locker {
  (Collect parcel) as Collect
  usecase "Verify pickup code" as Verify
  (Request help) as Help
}
Recipient -- Collect
Collect ..> Verify : <<include>>
Help ..> Collect : extends
