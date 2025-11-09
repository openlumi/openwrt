include $(TOPDIR)/rules.mk

LUCI_TITLE:=NRF52840 zigbee tools LuCI interface
LUCI_DEPENDS:=+luci-base +cmcumgr +flock +uclient-fetch +ca-bundle
LUCI_PKGARCH:=all
LUCI_DESCRIPTION:=Provides a webadmin for cmcumgr.

PKG_MAINTAINER:= Ivan Belokobylskiy <belokobylskij@gmail.com>
PKG_LICENSE:=Apache-2.0

define Package/luci-app-smptools/config
  config PACKAGE_luci-i18n-smptools-ru
    tristate "Russian translation for SMPTools"
    depends on PACKAGE_luci-app-smptools
endef

include ../../../feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
