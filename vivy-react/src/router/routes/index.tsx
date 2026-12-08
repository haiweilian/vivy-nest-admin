import { matchPath } from 'react-router-dom'
import { PageEnum } from '@/enums/pageEnum'
import type { AppRouteMenu } from '../types'

export const RootRoute: AppRouteMenu[] = [
  {
    path: '/',
    redirect: '/home',
  },
  {
    name: '首页',
    path: '/home',
    component: 'home/index',
    icon: 'ant-design:home-outlined',
  },
]

export const LoginRoute: AppRouteMenu = {
  name: '登录',
  path: PageEnum.BASE_LOGIN,
  component: 'login/index',
  layout: false,
  hideInMenu: true,
  public: true,
}

export const DocSpaceEditorRoute: AppRouteMenu = {
  name: '文档空间编辑',
  path: '/docs/editor/:spaceId',
  component: 'docs/space/editor/index',
  layout: false,
  hideInMenu: true,
}

export const DocSpaceShareRoute: AppRouteMenu = {
  name: '文档空间分享',
  path: '/docs/share/:shareToken',
  component: 'docs/space/share/index',
  layout: false,
  hideInMenu: true,
  public: true,
}

export const NotFoundRoute: AppRouteMenu = {
  path: '*',
  component: '404',
  hideInMenu: true,
}

export const AccountRoute: AppRouteMenu = {
  name: '账号管理',
  path: '/account',
  hideInMenu: true,
  children: [
    {
      name: '个人中心',
      path: 'center',
      component: 'account/center/index',
    },
  ],
}

export const localRoutes: AppRouteMenu[] = [
  ...RootRoute,
  LoginRoute,
  AccountRoute,
  DocSpaceEditorRoute,
  DocSpaceShareRoute,
  NotFoundRoute,
]

/** 判断路径是否匹配允许匿名访问的本地路由。 */
export const isPublicRoute = (pathname: string) =>
  localRoutes.some(({ path, public: isPublic }) => isPublic && !!path && matchPath(path, pathname))

/** 校验登录回跳地址，保留站内路径的查询参数和锚点。 */
export const getLoginRedirect = ({ origin, search }: Pick<Location, 'origin' | 'search'>) => {
  const redirect = new URLSearchParams(search).get('redirect')
  if (!redirect?.startsWith('/') || redirect.startsWith('//')) return PageEnum.BASE_HOME

  try {
    const target = new URL(redirect, origin)
    if (target.origin === origin && !matchPath(PageEnum.BASE_LOGIN, target.pathname)) return target.href
  } catch {
    // 无法解析的地址回到首页。
  }
  return PageEnum.BASE_HOME
}
