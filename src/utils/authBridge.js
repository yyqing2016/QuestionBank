let openLoginHandler = null

export function setOpenLoginHandler(handler) {
  openLoginHandler = handler
}

export function requestOpenLogin() {
  openLoginHandler?.()
}
