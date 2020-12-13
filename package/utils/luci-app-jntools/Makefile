include $(TOPDIR)/rules.mk

LUCI_TITLE:=JN516X zigbee tools LuCI interface
LUCI_DEPENDS:=+luci-base +jntools +flock +uclient-fetch +ca-bundle
LUCI_PKGARCH:=all
LUCI_DESCRIPTION:=Provides a webadmin for jntools.

PKG_MAINTAINER:= Ivan Belokobylskiy <belokobylskij@gmail.com>
PKG_LICENSE:=Apache-2.0

define Package/luci-app-jntools/config
  config PACKAGE_luci-i18n-jntools-ru
    tristate "Russian translation for Zigbee Tools"
    depends on PACKAGE_luci-app-jntools
endef

include ../../../feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
