# SPDX-License-Identifier: Apache-2.0

include $(TOPDIR)/rules.mk

PKG_NAME:=lumi-alsa-config
PKG_RELEASE:=1
PKG_LICENSE:=Apache-2.0
PKG_MAINTAINER:=Igor Listopad <dev@listopad.email>

include $(INCLUDE_DIR)/package.mk

define Package/lumi-alsa-config
  SECTION:=sound
  CATEGORY:=Sound
  TITLE:=ALSA configuration for Lumi gateways
  DEPENDS:=+alsa-utils
  PKGARCH:=all
endef

define Package/lumi-alsa-config/conffiles
/etc/asound.conf
/etc/asound.state
endef

define Build/Compile
endef

define Package/lumi-alsa-config/install
	$(INSTALL_DIR) $(1)/etc/init.d
	$(INSTALL_DATA) ./files/asound.conf ./files/asound.state $(1)/etc/
	$(INSTALL_BIN) ./files/alsa-restore $(1)/etc/init.d/
endef

$(eval $(call BuildPackage,lumi-alsa-config))
